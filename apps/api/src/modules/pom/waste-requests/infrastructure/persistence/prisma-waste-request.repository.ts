import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { WASTE_REQUEST_STALE_EDIT_MESSAGE } from '@repo/shared';
import {
  ORDER_EXTENSION,
  type OrderExtensionPort,
} from '../../domain/ports/order-extension.port';
import { NEUTRAL_ORDER_EXTENSION } from '../../domain/neutral-order-extension';
import { omitKeys } from '../../../../../common/extension/omit-keys';
import {
  createOrderStops,
  ORDER_STOPS_SELECT,
  orderStopsFields,
  type OrderStopRow,
} from '../../../../../lib/order-pickup';
import {
  createOrderCreditCheck,
  ORDER_CREDIT_CHECK_SELECT,
  orderCreditCheckFields,
  writeOrderCreditCheck,
  type OrderCreditCheckRow,
} from '../../../../../lib/order-credit-check';
import {
  createOrderClientDelivery,
  ORDER_CLIENT_DELIVERY_SELECT,
  ORDER_CLIENT_DELIVERY_VEHICLES_SELECT,
  orderClientDeliveryFields,
  writeOrderClientDelivery,
  type OrderClientDeliveryInput,
  type OrderClientDeliveryRow,
  type OrderClientDeliveryVehicleRow,
} from '../../../../../lib/order-client-delivery';
import {
  contractVehiclesCreate,
  createOrderContract,
  hasNonEmptyValue,
  hasQuoteChanges,
  legalRepresentativeOf,
  ORDER_CONTRACT_SELECT,
  ORDER_QUOTE_SELECT,
  orderContractFields,
  orderQuoteFields,
  quoteChangesOf,
  type OrderContractRow,
  type OrderQuoteRow,
} from '../../../../../lib/order-commercial';
import {
  createOrderTransport,
  ORDER_TRANSPORT_SELECT,
  orderTransportFields,
  upsertOrderTransport,
  type OrderTransportRow,
} from '../../../../../lib/order-transport';
import {
  Prisma,
  type Order as PrismaWasteRequest,
  type OrderLine as PrismaWasteRequestItem,
} from '@prisma/client';
import {
  bogotaPickupCutoff,
  isWasteRequestOverdue,
  nextWasteRequestService,
  normalizeDocumentNumber,
  ORDER_IN_PROGRESS_CATEGORIES,
  type OrderWorkflowStateRef,
  type WasteRequestDeliveryInput,
} from '@repo/shared';
import { parseDateOnly } from '../../../../../common/date/parse-date-only';
import { bogotaTodayDate } from '../../../../../common/date/bogota-date';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { RealtimeEventsService } from '../../../../core/realtime/realtime-events.service';
import { FolioService } from '../../application/folio.service';
import { DeliveryProposalStore } from '../../../../yms/delivery-proposals/application/delivery-proposal-store.service';
import {
  WasteRequest,
  asOrderStatus,
  type WasteRequestService,
} from '../../domain/entities/waste-request.entity';
import { loadWasteRequestServices } from './waste-request-services.loader';
import {
  assertOrderStatus,
  lockOrderStatus,
  recordOrderStatusChange,
  statusChangeInstant,
} from '../../../order-workflow/infrastructure/order-status-history';
import {
  ClientPortalOwnership,
  WasteRequestListQuery,
  WasteRequestPage,
  WasteRequestRepositoryPort,
  WasteRequestCarteraUpdate,
  WasteRequestStatusUpdate,
  WasteRequestQuotePricing,
  WasteRequestItemTariffAssignment,
  WasteRequestTransportTariffAssignment,
  WasteRequestContractData,
  NegotiatedClientTariffs,
  WasteRequestToCreate,
  WasteRequestToUpdate,
} from '../../domain/ports/waste-request.repository.port';
import { clientTariffKeys } from '../../../../../lib/client-tariff-rows';

const FOLIO_CREATE_RETRIES = 3;

const BASE_INCLUDE = {
  client: { select: { siesaVerified: true } },
  workflowState: {
    select: {
      code: true,
      name: true,
      clientName: true,
      category: true,
      color: true,
    },
  },
  assignedMember: {
    include: { user: { select: { id: true, name: true, email: true } } },
  },
  stops: ORDER_STOPS_SELECT,
  transport: { select: ORDER_TRANSPORT_SELECT },
  quote: { select: ORDER_QUOTE_SELECT },
  contract: { select: ORDER_CONTRACT_SELECT },
  creditCheck: { select: ORDER_CREDIT_CHECK_SELECT },
  clientDelivery: ORDER_CLIENT_DELIVERY_SELECT,
  clientDeliveryVehicles: ORDER_CLIENT_DELIVERY_VEHICLES_SELECT,
  items: {
    orderBy: { id: 'asc' },
    include: {
      wasteType: { select: { id: true, code: true, name: true } },
    },
  },
} as const;

type WasteRequestInclude = typeof BASE_INCLUDE;

function includeWith(extension: OrderExtensionPort): WasteRequestInclude {
  return {
    ...BASE_INCLUDE,
    ...extension.orderInclude,
    items: {
      ...BASE_INCLUDE.items,
      include: { ...BASE_INCLUDE.items.include, ...extension.lineInclude },
    },
  } as WasteRequestInclude;
}

type PrismaWasteRequestItemWithTreatment = PrismaWasteRequestItem & {
  wasteType: { id: string; code: string; name: string } | null;
};

type PrismaWasteRequestWithItems = PrismaWasteRequest & {
  stops?: OrderStopRow[];
  transport?: OrderTransportRow | null;
  quote?: OrderQuoteRow | null;
  contract?: OrderContractRow | null;
  creditCheck?: OrderCreditCheckRow | null;
  clientDelivery?: OrderClientDeliveryRow | null;
  clientDeliveryVehicles?: OrderClientDeliveryVehicleRow[];
  client?: { siesaVerified: boolean } | null;
  workflowState?: OrderWorkflowStateRef;
  items?: PrismaWasteRequestItemWithTreatment[];
  assignedMember?: {
    id: string;
    user: { id: string; name: string; email: string | null };
  } | null;
};

function toItem(
  source: PrismaWasteRequestItemWithTreatment,
  extension: OrderExtensionPort,
) {
  const item = omitKeys(source, extension.lineKeys);
  return {
    ...item,
    ...extension.lineFields(source),
    approximateQuantity: item.approximateQuantity.toNumber(),
    tariffValue: item.tariffValue === null ? null : item.tariffValue.toNumber(),
    listTariffValue:
      item.listTariffValue === null ? null : item.listTariffValue.toNumber(),
    lineValue: item.lineValue === null ? null : item.lineValue.toNumber(),
    requestedKg: decimalOrNull(item.requestedKg),
    deliveredKg: item.deliveredKg.toNumber(),
  };
}

function keepEarlierValidFrom(existing: Date | null, today: Date): Date | null {
  if (existing === null) return null;
  return existing.getTime() <= today.getTime() ? existing : today;
}

function clientDeliveryInput(
  delivery: WasteRequestDeliveryInput | null | undefined,
): OrderClientDeliveryInput | null | undefined {
  if (!delivery) return delivery;
  return {
    vehicleIds: delivery.vehicleIds,
    principalVehicleId: delivery.principalVehicleId,
    deliveryDate: delivery.estimatedDate
      ? parseDateOnly(delivery.estimatedDate)
      : null,
  };
}

function decimalOrNull(value: { toNumber(): number } | null): number | null {
  return value === null ? null : value.toNumber();
}

function toWasteRequest(
  source: PrismaWasteRequestWithItems,
  services: WasteRequestService[],
  extension: OrderExtensionPort,
): WasteRequest {
  const {
    transport,
    quote,
    contract,
    creditCheck,
    clientDelivery,
    clientDeliveryVehicles,
    ...order
  } = omitKeys(source, extension.orderKeys);
  const extensionFields = extension.orderFields(source);
  const row = {
    ...order,
    ...orderClientDeliveryFields(clientDelivery, clientDeliveryVehicles),
    ...orderTransportFields(transport),
    ...orderQuoteFields(quote),
    ...orderContractFields(contract),
    ...orderCreditCheckFields(creditCheck),
  };
  const items = (row.items ?? []).map((item) => toItem(item, extension));
  const transportValue = decimalOrNull(row.transportValue);
  const pricedItems = items.filter((item) => item.lineValue !== null);
  let tariffValue: number | null;
  if (pricedItems.length > 0 || transportValue !== null) {
    tariffValue =
      Math.round(
        (pricedItems.reduce((sum, item) => sum + (item.lineValue ?? 0), 0) +
          (transportValue ?? 0)) *
          100,
      ) / 100;
  } else {
    const ratesSum = items.reduce(
      (sum, item) => sum + (item.tariffValue ?? 0),
      0,
    );
    tariffValue =
      row.tripsCount !== null && ratesSum > 0
        ? Math.round(row.tripsCount * ratesSum * 100) / 100
        : null;
  }
  const { client, stops, workflowState, ...rest } = row;
  if (!workflowState) {
    throw new Error(`La solicitud ${row.id} se leyó sin su etapa`);
  }
  return {
    ...rest,
    status: asOrderStatus(row.status),
    workflowState,
    isPublicUtility: extensionFields.isPublicUtility,
    nuapCode: extensionFields.nuapCode,
    contractType: extensionFields.contractType,
    ...orderStopsFields(stops),
    generators: extensionFields.generators,
    services,
    nextService: nextWasteRequestService(services),
    overdue: isWasteRequestOverdue(
      { category: workflowState.category, services },
      new Date(),
    ),
    clientSiesaVerified: client?.siesaVerified ?? true,
    items,
    assignedMember: row.assignedMember ?? null,
    vehicleTariffValue: decimalOrNull(row.vehicleTariffValue),
    listVehicleTariffValue: decimalOrNull(row.listVehicleTariffValue),
    transportValue,
    tariffValue,
    quotedValue: row.quotedValue === null ? null : row.quotedValue.toNumber(),
    quoteVatRate: decimalOrNull(row.quoteVatRate),
    quoteVatValue: decimalOrNull(row.quoteVatValue),
    requestedKg: decimalOrNull(row.requestedKg),
    deliveredKg: row.deliveredKg.toNumber(),
  };
}

const IN_PROGRESS: Prisma.OrderWhereInput = {
  workflowState: { category: { in: [...ORDER_IN_PROGRESS_CATEGORIES] } },
};

async function overdueRequestIds(
  client: Prisma.TransactionClient,
  organizationId: string,
  now: Date,
): Promise<string[]> {
  const { today, minutes } = bogotaPickupCutoff(now);
  const todayDate = new Date(`${today}T00:00:00Z`);
  const currentTime = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  const rows = await client.tripStop.findMany({
    where: {
      organizationId,
      externalRequestId: { not: null },
      completedAt: null,
      status: { notIn: ['PENDIENTE_INGRESO', 'EJECUTADO', 'CANCELADO'] },
      OR: [
        { serviceDate: { lt: todayDate } },
        { serviceDate: todayDate, pickupTime: { lt: currentTime } },
      ],
    },
    select: { externalRequestId: true },
    distinct: ['externalRequestId'],
  });
  return rows
    .map((row) => row.externalRequestId)
    .filter((id): id is string => id !== null);
}

async function hydrateMany(
  client: Prisma.TransactionClient,
  rows: PrismaWasteRequestWithItems[],
  extension: OrderExtensionPort,
): Promise<WasteRequest[]> {
  const services = await loadWasteRequestServices(
    client,
    rows.map((row) => row.id),
  );
  return rows.map((row) =>
    toWasteRequest(row, services.get(row.id) ?? [], extension),
  );
}

async function hydrate(
  client: Prisma.TransactionClient,
  row: PrismaWasteRequestWithItems,
  extension: OrderExtensionPort,
): Promise<WasteRequest> {
  const [request] = await hydrateMany(client, [row], extension);
  return request;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: string }).code === 'P2002'
  );
}

@Injectable()
export class PrismaWasteRequestRepository implements WasteRequestRepositoryPort {
  private readonly extension: OrderExtensionPort;
  private readonly include: WasteRequestInclude;

  constructor(
    private readonly prisma: PrismaService,
    private readonly folioService: FolioService,
    @Optional()
    @Inject(ORDER_EXTENSION)
    extension?: OrderExtensionPort,
    private readonly realtime?: RealtimeEventsService,
  ) {
    this.extension = extension ?? NEUTRAL_ORDER_EXTENSION;
    this.include = includeWith(this.extension);
  }

  async create(
    organizationId: string,
    data: WasteRequestToCreate,
  ): Promise<WasteRequest> {
    let lastError: unknown;
    for (let attempt = 0; attempt < FOLIO_CREATE_RETRIES; attempt++) {
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          const folio = await this.folioService.next(tx, organizationId);
          const workflowVersionId = data.workflowVersionId;
          const created = await tx.order.create({
            data: {
              organizationId,
              workflowVersionId,
              folio,
              channel: data.channel,
              status: data.status,
              statusReason: data.statusReason,
              pendienteDeProgramacion: data.pendienteDeProgramacion,
              requesterDocumentTypeId: data.requesterDocumentTypeId,
              requesterDocumentNumber: normalizeDocumentNumber(
                data.requesterDocumentNumber,
              ),
              requesterRut: data.requesterRut ?? null,
              requesterName: data.requesterName,
              requesterEmail: data.requesterEmail,
              requesterPhone: data.requesterPhone,
              contract: createOrderContract(data),
              ...this.extension.orderCreate(data),
              requiresTransport: data.requiresTransport,
              requestedKg: data.requestedKg,
              transport: createOrderTransport(data),
              stops: createOrderStops({
                ...data,
                pickupStartDate: data.pickupStartDate
                  ? parseDateOnly(data.pickupStartDate)
                  : null,
              }),
              observations: data.observations,
              dataProcessingAccepted: data.dataProcessingAccepted,
              paymentTerms: data.paymentTerms,
              clientId: data.clientId,
              creditCheck: createOrderCreditCheck({
                carteraHasOverdue: data.carteraHasOverdue,
                carteraCheckFailed: data.carteraCheckFailed,
                carteraCheckedAt: data.carteraCheckedAt,
                creditStudyAuthorized: data.creditStudyAuthorized,
              }),
              assignedMemberId: data.assignedMemberId ?? null,
              ...createOrderClientDelivery(clientDeliveryInput(data.delivery)),
              items: {
                create: data.items.map((item) => ({
                  wasteTypeId: item.wasteTypeId,
                  approximateQuantity: item.approximateQuantity,
                  measurementUnitId: item.measurementUnitId,
                  tarifaResiduoId: item.tarifaResiduoId,
                  tariffValue: item.tariffValue,
                  listTariffValue: item.listTariffValue,
                  lineValue: item.lineValue,
                  requestedKg: item.requestedKg,
                  ...this.extension.lineCreate(item),
                })),
              },
            },
            include: this.include,
          });
          await recordOrderStatusChange(tx, {
            organizationId,
            orderId: created.id,
            workflowVersionId,
            from: null,
            to: created.status,
            reason: created.statusReason,
            changedByUserId: created.statusChangedBy,
            changedAt: created.statusChangedAt ?? created.submittedAt,
            action: data.transition.action,
            trigger: data.transition.trigger,
            requirementsSnapshot: data.transition.requirementsSnapshot,
          });

          if (data.draftId) {
            await tx.orderDocument.updateMany({
              where: { draftId: data.draftId },
              data: { wasteRequestId: created.id, draftId: null },
            });
            await tx.orderDraft.update({
              where: { id: data.draftId },
              data: { consumedAt: new Date() },
            });
          }

          return created;
        });
        return hydrate(this.prisma, row, this.extension);
      } catch (error) {
        lastError = error;
        if (!isUniqueViolation(error)) throw error;
      }
    }
    throw lastError;
  }

  async findAll(
    organizationId: string,
    query: WasteRequestListQuery,
  ): Promise<WasteRequestPage> {
    const where: Prisma.OrderWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.status === 'PENDIENTE_PROGRAMACION'
        ? { ...IN_PROGRESS, pendienteDeProgramacion: true }
        : query.status
          ? {
              status: query.status,
              NOT: { ...IN_PROGRESS, pendienteDeProgramacion: true },
            }
          : {}),
      ...(query.clientId ? { clientId: query.clientId } : {}),
      ...(query.search
        ? {
            OR: [
              { folio: { contains: query.search, mode: 'insensitive' } },
              {
                requesterName: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              {
                requesterDocumentNumber: {
                  contains: query.search,
                  mode: 'insensitive',
                },
              },
              ...(normalizeDocumentNumber(query.search)
                ? [
                    {
                      requesterDocumentNumber: {
                        contains: normalizeDocumentNumber(query.search),
                      },
                    },
                  ]
                : []),
            ],
          }
        : {}),
      ...(query.treatmentId
        ? {
            items: {
              some: this.extension.lineWhereTreatment(query.treatmentId),
            },
          }
        : {}),
      ...(query.wasteTypeId
        ? { items: { some: { wasteTypeId: query.wasteTypeId } } }
        : {}),
      ...(query.clientStatus === 'NEW'
        ? { client: { siesaVerified: false } }
        : query.clientStatus === 'EXISTING'
          ? { client: { siesaVerified: true } }
          : {}),
      ...(query.assignedMemberId
        ? { assignedMemberId: query.assignedMemberId }
        : {}),
      ...(query.requiresTransport !== undefined
        ? { requiresTransport: query.requiresTransport }
        : {}),
    };
    if (query.overdue !== undefined) {
      const overdueIds = await overdueRequestIds(
        this.prisma,
        organizationId,
        new Date(),
      );
      where.AND = [
        query.overdue
          ? { ...IN_PROGRESS, id: { in: overdueIds } }
          : { NOT: { ...IN_PROGRESS, id: { in: overdueIds } } },
      ];
    }

    if (query.readyToClose !== undefined) {
      const readyToClose: Prisma.OrderWhereInput = {
        ...IN_PROGRESS,
        closeSuggestedAt: { not: null },
      };
      where.AND = [
        ...(Array.isArray(where.AND)
          ? where.AND
          : where.AND
            ? [where.AND]
            : []),
        query.readyToClose ? readyToClose : { NOT: readyToClose },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: this.include,
        orderBy: [{ submittedAt: 'desc' }, { id: 'asc' }],
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.order.count({ where }),
    ]);

    return {
      items: await hydrateMany(this.prisma, rows, this.extension),
      total,
    };
  }

  async findById(id: string): Promise<WasteRequest | null> {
    const row = await this.prisma.order.findUnique({
      where: { id, deletedAt: null },
      include: this.include,
    });
    return row ? hydrate(this.prisma, row, this.extension) : null;
  }

  async update(id: string, data: WasteRequestToUpdate): Promise<WasteRequest> {
    const legalRepresentative = legalRepresentativeOf(data);
    const row = await this.prisma.$transaction(async (tx) => {
      if (data.expectedUpdatedAt) {
        const [current] = await tx.$queryRaw<{ updated_at: Date }[]>`
          SELECT updated_at FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
        if (
          current &&
          current.updated_at.getTime() !==
            new Date(data.expectedUpdatedAt).getTime()
        ) {
          throw new ConflictException(WASTE_REQUEST_STALE_EDIT_MESSAGE);
        }
      }
      if (!hasNonEmptyValue(legalRepresentative)) {
        await tx.orderContract.updateMany({
          where: { orderId: id },
          data: legalRepresentative,
        });
      }
      const creditCheck = await writeOrderCreditCheck(tx, id, {
        creditStudyAuthorized: data.creditStudyAuthorized,
      });
      const clientDelivery =
        data.delivery !== undefined
          ? await writeOrderClientDelivery(tx, id, {
              delivery: clientDeliveryInput(data.delivery),
            })
          : {};
      await tx.orderLine.deleteMany({ where: { wasteRequestId: id } });
      await this.extension.clearOrder(tx, id);
      await tx.orderTransport.deleteMany({ where: { orderId: id } });
      await tx.orderStop.deleteMany({
        where: { orderId: id, kind: { in: ['PICKUP', 'DELIVERY'] } },
      });
      return tx.order.update({
        where: { id, deletedAt: null },
        include: this.include,
        data: {
          requesterDocumentTypeId: data.requesterDocumentTypeId,
          requesterDocumentNumber: normalizeDocumentNumber(
            data.requesterDocumentNumber,
          ),
          requesterRut: data.requesterRut ?? null,
          requesterName: data.requesterName,
          requesterEmail: data.requesterEmail,
          requesterPhone: data.requesterPhone,
          ...(hasNonEmptyValue(legalRepresentative)
            ? {
                contract: {
                  upsert: {
                    create: legalRepresentative,
                    update: legalRepresentative,
                  },
                },
              }
            : {}),
          ...this.extension.orderUpdate(data),
          requiresTransport: data.requiresTransport,
          requestedKg: data.requestedKg,
          transport: createOrderTransport(data),
          stops: createOrderStops({
            ...data,
            pickupStartDate: data.pickupStartDate
              ? parseDateOnly(data.pickupStartDate)
              : null,
          }),
          observations: data.observations,
          dataProcessingAccepted: data.dataProcessingAccepted,
          paymentTerms: data.paymentTerms,
          ...creditCheck,
          ...clientDelivery,
          items: {
            create: data.items.map((item) => ({
              wasteTypeId: item.wasteTypeId,
              approximateQuantity: item.approximateQuantity,
              measurementUnitId: item.measurementUnitId,
              tarifaResiduoId: item.tarifaResiduoId,
              tariffValue: item.tariffValue,
              listTariffValue: item.listTariffValue,
              lineValue: item.lineValue,
              requestedKg: item.requestedKg,
              ...this.extension.lineCreate(item),
            })),
          },
        },
      });
    });
    return hydrate(this.prisma, row, this.extension);
  }

  async updateStatus(
    id: string,
    data: WasteRequestStatusUpdate,
  ): Promise<WasteRequest> {
    const row = await this.prisma.$transaction((tx) =>
      this.writeStatusRow(tx, id, data),
    );
    await this.statusEffects(this.prisma, id, data);
    return hydrate(this.prisma, row, this.extension);
  }

  async applyQuote(
    id: string,
    pricing: WasteRequestQuotePricing,
    status: WasteRequestStatusUpdate,
    contract: WasteRequestContractData,
  ): Promise<WasteRequest> {
    return this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id },
        data: {
          contract: {
            upsert: {
              create: {
                contractStartDate: parseDateOnly(contract.startDate),
                contractEndDate: parseDateOnly(contract.endDate),
                contractDurationMonths: contract.durationMonths,
                vehicles: { create: contractVehiclesCreate(contract.vehicles) },
              },
              update: {
                contractStartDate: parseDateOnly(contract.startDate),
                contractEndDate: parseDateOnly(contract.endDate),
                contractDurationMonths: contract.durationMonths,
                vehicles: {
                  deleteMany: {},
                  create: contractVehiclesCreate(contract.vehicles),
                },
              },
            },
          },
        },
      });
      for (const item of pricing.items) {
        await tx.orderLine.update({
          where: { id: item.id },
          data: { tariffValue: item.tariffValue, lineValue: item.lineValue },
        });
      }
      if (pricing.vehicleTariffValue !== undefined) {
        await tx.order.update({
          where: { id },
          data: {
            transport: upsertOrderTransport({
              vehicleTariffValue: pricing.vehicleTariffValue,
              transportValue: pricing.transportValue ?? null,
            }),
          },
        });
      }
      return this.writeStatus(tx, id, status);
    });
  }

  async setManualTrips(id: string, trips: number): Promise<void> {
    await this.prisma.order.update({
      where: { id },
      data: {
        transport: upsertOrderTransport({
          manualTrips: trips,
          tripsCount: trips,
        }),
      },
    });
  }

  async setAxleConfiguration(
    id: string,
    axleConfigurationId: string,
    tripsCount: number,
  ): Promise<void> {
    await this.prisma.order.update({
      where: { id },
      data: {
        transport: upsertOrderTransport({ axleConfigurationId, tripsCount }),
      },
    });
  }

  async assignTariffs(
    id: string,
    items: WasteRequestItemTariffAssignment[],
    transport: WasteRequestTransportTariffAssignment | null,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      if (transport) {
        await tx.order.update({
          where: { id },
          data: { transport: upsertOrderTransport(transport) },
        });
      }
      for (const item of items) {
        await tx.orderLine.update({
          where: { id: item.id, wasteRequestId: id },
          data: {
            tarifaResiduoId: item.tarifaResiduoId,
            tariffValue: item.tariffValue,
            listTariffValue: item.listTariffValue,
            lineValue: item.lineValue,
            ...this.extension.lineUpdate({
              treatmentId: item.treatmentId,
              disposalSiteId: item.disposalSiteId,
            }),
          },
        });
      }
    });
  }

  async acceptQuote(
    id: string,
    status: WasteRequestStatusUpdate,
    tariffs: NegotiatedClientTariffs,
  ): Promise<WasteRequest> {
    const today = bogotaTodayDate();
    return this.prisma.$transaction(async (tx) => {
      const negotiated = [
        ...tariffs.residuos.map((residuo) => ({
          tariffId: residuo.tarifaResiduoId,
          negotiatedValue: residuo.negotiatedValue,
        })),
        ...(tariffs.vehiculo
          ? [
              {
                tariffId: tariffs.vehiculo.tarifaVehiculoId,
                negotiatedValue: tariffs.vehiculo.negotiatedValue,
              },
            ]
          : []),
      ];
      for (const tariff of negotiated) {
        const existing = await tx.clientTariff.findUnique({
          where: {
            clientId_tariffId: {
              clientId: tariffs.clientId,
              tariffId: tariff.tariffId,
            },
          },
        });
        if (existing) {
          await tx.clientTariff.update({
            where: { id: existing.id },
            data: {
              negotiatedValue: tariff.negotiatedValue,
              validFrom: keepEarlierValidFrom(existing.validFrom, today),
              validUntil: null,
            },
          });
        } else {
          await tx.clientTariff.create({
            data: {
              ...(await clientTariffKeys(
                tx,
                tariffs.clientId,
                tariff.tariffId,
              )),
              negotiatedValue: tariff.negotiatedValue,
              validFrom: today,
              validUntil: null,
            },
          });
        }
      }
      return this.writeStatus(tx, id, status);
    });
  }

  private async writeStatus(
    client: Prisma.TransactionClient,
    id: string,
    data: WasteRequestStatusUpdate,
  ): Promise<WasteRequest> {
    const row = await this.writeStatusRow(client, id, data);
    const canceledProposals = await this.statusEffects(client, id, data);
    if (canceledProposals > 0) {
      this.realtime?.publishDeliveryProposalUpdate(row.organizationId);
    }
    return hydrate(client, row, this.extension);
  }

  private async writeStatusRow(
    client: Prisma.TransactionClient,
    id: string,
    data: WasteRequestStatusUpdate,
  ) {
    const locked = await lockOrderStatus(client, id);
    assertOrderStatus(locked, data.expectedStatus);
    const quoteChanges = quoteChangesOf({
      quotedValue: data.quotedValue,
      quoteVatRate: data.quoteVatRate,
      quoteVatValue: data.quoteVatValue,
      quoteObservations: data.quoteObservations,
      quoteRespondedAt: data.quoteRespondedAt,
    });
    const upsertQuote = hasNonEmptyValue(quoteChanges);
    const creditCheck = await writeOrderCreditCheck(client, id, {
      carteraHasOverdue: data.carteraHasOverdue,
      carteraCheckFailed: data.carteraCheckFailed,
      carteraCheckedAt: data.carteraCheckedAt,
      carteraOverdueApproved: data.carteraOverdueApproved,
    });
    const clientDelivery = await writeOrderClientDelivery(client, id, {
      principalVehicleId: data.deliveryPrincipalVehicleId,
      deliveryDate: data.deliveryDate,
    });
    if (hasQuoteChanges(quoteChanges) && !upsertQuote) {
      await client.orderQuote.updateMany({
        where: { orderId: id },
        data: quoteChanges,
      });
    }
    const row = await client.order.update({
      where: { id },
      include: this.include,
      data: {
        status: data.status,
        statusReason: data.statusReason,
        statusChangedAt: data.statusChangedAt,
        statusChangedBy: data.statusChangedBy,
        ...creditCheck,
        ...(data.assignedMemberId !== undefined
          ? { assignedMemberId: data.assignedMemberId }
          : {}),
        ...(data.pendienteDeProgramacion !== undefined
          ? { pendienteDeProgramacion: data.pendienteDeProgramacion }
          : data.transition?.effect.schedulingPending
            ? { pendienteDeProgramacion: true }
            : {}),
        ...(upsertQuote
          ? {
              quote: {
                upsert: { create: quoteChanges, update: quoteChanges },
              },
            }
          : {}),
        ...clientDelivery,
      },
    });
    if (row.status !== locked.status) {
      await recordOrderStatusChange(client, {
        organizationId: locked.organizationId,
        orderId: id,
        workflowVersionId: locked.workflowVersionId,
        from: locked.status,
        to: row.status,
        reason: row.statusReason,
        changedByUserId: row.statusChangedBy,
        changedAt: statusChangeInstant(
          locked.statusChangedAt,
          row.statusChangedAt,
        ),
        idempotencyKey: data.idempotencyKey,
        action: data.transition?.action,
        trigger: data.transition?.trigger,
        requirementsSnapshot: data.transition?.requirementsSnapshot,
        effects: data.transition?.effects,
      });
    }
    return row;
  }

  private async statusEffects(
    client: Prisma.TransactionClient,
    id: string,
    data: WasteRequestStatusUpdate,
  ): Promise<number> {
    const effect = data.transition?.effect;
    if (!effect) return 0;
    let canceledProposals = 0;
    if (effect.cancelProposals) {
      try {
        canceledProposals = await DeliveryProposalStore.cancelPendingForRequest(
          client,
          id,
          effect.cancelProposals,
        );
      } catch (error) {
        new Logger(PrismaWasteRequestRepository.name).error(
          'No se pudieron cancelar las programaciones pendientes de ' + id,
          error,
        );
      }
    }
    if (effect.cancelReceivingWindows) {
      try {
        await client.receivingWindow.updateMany({
          where: { externalRequestId: id, status: 'ACTIVA' },
          data: {
            status: 'CANCELADA',
            closedAt: new Date(),
            closedReason:
              data.statusReason ??
              (effect.cancelProposals === 'CERRADA'
                ? 'Solicitud cerrada'
                : 'Solicitud rechazada'),
            closedByUserId: data.statusChangedBy ?? null,
          },
        });
      } catch (error) {
        new Logger(PrismaWasteRequestRepository.name).error(
          'No se pudieron cancelar las franjas de ingreso de ' + id,
          error,
        );
      }
    }
    return canceledProposals;
  }

  async updateCartera(
    id: string,
    data: WasteRequestCarteraUpdate,
  ): Promise<WasteRequest> {
    const row = await this.prisma.$transaction(async (tx) => {
      const creditCheck = await writeOrderCreditCheck(tx, id, {
        carteraHasOverdue: data.carteraHasOverdue,
        carteraCheckFailed: data.carteraCheckFailed,
        carteraCheckedAt: data.carteraCheckedAt,
      });
      return tx.order.update({
        where: { id },
        include: this.include,
        data: { updatedAt: data.updatedAt, ...creditCheck },
      });
    });
    return hydrate(this.prisma, row, this.extension);
  }

  async remove(id: string): Promise<WasteRequest> {
    const row = await this.prisma.order.update({
      where: { id },
      include: this.include,
      data: { deletedAt: new Date() },
    });
    return hydrate(this.prisma, row, this.extension);
  }

  async findForClientPortal(
    accounts: ClientPortalOwnership[],
  ): Promise<WasteRequest[]> {
    if (accounts.length === 0) return [];
    const rows = await this.prisma.order.findMany({
      where: {
        deletedAt: null,
        OR: accounts.map((a) => ({
          organizationId: a.organizationId,
          clientId: a.clientId,
        })),
      },
      include: this.include,
      orderBy: [{ submittedAt: 'desc' }, { id: 'asc' }],
    });
    return hydrateMany(this.prisma, rows, this.extension);
  }
}
