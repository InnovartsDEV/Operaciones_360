import { Injectable } from '@nestjs/common';
import type {
  Prisma,
  WasteRequest as PrismaWasteRequest,
  WasteRequestItem as PrismaWasteRequestItem,
} from '@prisma/client';
import { normalizeDocumentNumber } from '@repo/shared';
import { parseDateOnly } from '../../../../../common/date/parse-date-only';
import { PrismaService } from '../../../../prisma/prisma.service';
import { FolioService } from '../../application/folio.service';
import { WasteRequest } from '../../domain/entities/waste-request.entity';
import {
  ClientPortalOwnership,
  WasteRequestListQuery,
  WasteRequestPage,
  WasteRequestRepositoryPort,
  WasteRequestCarteraUpdate,
  WasteRequestStatusUpdate,
  WasteRequestToCreate,
  WasteRequestToUpdate,
} from '../../domain/ports/waste-request.repository.port';

const FOLIO_CREATE_RETRIES = 3;

const wasteRequestInclude = {
  assignedMember: {
    include: { user: { select: { id: true, name: true, email: true } } },
  },
  items: {
    include: {
      treatment: { select: { id: true, name: true, active: true } },
      wasteType: { select: { id: true, code: true, name: true } },
    },
  },
} as const;

type PrismaWasteRequestItemWithTreatment = PrismaWasteRequestItem & {
  wasteType: { id: string; code: string; name: string } | null;
  treatment: { id: string; name: string; active: boolean } | null;
};

type PrismaWasteRequestWithItems = PrismaWasteRequest & {
  items?: PrismaWasteRequestItemWithTreatment[];
  assignedMember?: {
    id: string;
    user: { id: string; name: string; email: string | null };
  } | null;
};

function toItem(item: PrismaWasteRequestItemWithTreatment) {
  return {
    ...item,
    approximateQuantity: item.approximateQuantity.toNumber(),
    tariffValue: item.tariffValue === null ? null : item.tariffValue.toNumber(),
    lineValue: item.lineValue === null ? null : item.lineValue.toNumber(),
  };
}

function decimalOrNull(value: { toNumber(): number } | null): number | null {
  return value === null ? null : value.toNumber();
}

function toWasteRequest(row: PrismaWasteRequestWithItems): WasteRequest {
  const items = (row.items ?? []).map(toItem);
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
  return {
    ...row,
    items,
    assignedMember: row.assignedMember ?? null,
    vehicleTariffValue: decimalOrNull(row.vehicleTariffValue),
    transportValue,
    tariffValue,
    quotedValue: row.quotedValue === null ? null : row.quotedValue.toNumber(),
  };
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly folioService: FolioService,
  ) {}

  async create(
    organizationId: string,
    data: WasteRequestToCreate,
  ): Promise<WasteRequest> {
    let lastError: unknown;
    for (let attempt = 0; attempt < FOLIO_CREATE_RETRIES; attempt++) {
      try {
        const row = await this.prisma.$transaction(async (tx) => {
          const folio = await this.folioService.next(tx, organizationId);
          const created = await tx.wasteRequest.create({
            data: {
              organizationId,
              folio,
              channel: data.channel,
              status: data.status,
              statusReason: data.statusReason,
              requesterDocumentTypeId: data.requesterDocumentTypeId,
              requesterDocumentNumber: normalizeDocumentNumber(
                data.requesterDocumentNumber,
              ),
              requesterRut: data.requesterRut ?? null,
              requesterName: data.requesterName,
              requesterEmail: data.requesterEmail,
              requesterPhone: data.requesterPhone,
              isPublicUtility: data.isPublicUtility,
              nuapCode: data.nuapCode,
              contractType: data.contractType,
              isWasteGenerator: data.isWasteGenerator,
              wasteGeneratorName: data.wasteGeneratorName,
              requiresTransport: data.requiresTransport,
              vehicleTypeId: data.vehicleTypeId,
              manualTrips: data.manualTrips,
              tripsCount: data.tripsCount,
              tarifaVehiculoId: data.tarifaVehiculoId,
              vehicleTariffValue: data.vehicleTariffValue,
              transportValue: data.transportValue,
              pickupAddress: data.pickupAddress,
              pickupDepartment: data.pickupDepartment,
              pickupCity: data.pickupCity,
              pickupLat: data.pickupLat,
              pickupLng: data.pickupLng,
              pickupFrequencyId: data.pickupFrequencyId,
              pickupStartDate: data.pickupStartDate
                ? parseDateOnly(data.pickupStartDate)
                : null,
              pickupWeekdays: data.pickupWeekdays,
              observations: data.observations,
              dataProcessingAccepted: data.dataProcessingAccepted,
              paymentTerms: data.paymentTerms,
              creditStudyAuthorized: data.creditStudyAuthorized,
              clientId: data.clientId,
              carteraHasOverdue: data.carteraHasOverdue,
              carteraCheckFailed: data.carteraCheckFailed,
              carteraCheckedAt: data.carteraCheckedAt,
              assignedMemberId: data.assignedMemberId ?? null,
              items: {
                create: data.items.map((item) => ({
                  wasteTypeId: item.wasteTypeId,
                  approximateQuantity: item.approximateQuantity,
                  measurementUnitId: item.measurementUnitId,
                  tarifaResiduoId: item.tarifaResiduoId,
                  tariffValue: item.tariffValue,
                  lineValue: item.lineValue,
                  treatmentId: item.treatmentId,
                  disposalSiteId: item.disposalSiteId,
                })),
              },
            },
            include: wasteRequestInclude,
          });

          if (data.draftId) {
            await tx.wasteRequestDocument.updateMany({
              where: { draftId: data.draftId },
              data: { wasteRequestId: created.id, draftId: null },
            });
            await tx.wasteRequestDraft.update({
              where: { id: data.draftId },
              data: { consumedAt: new Date() },
            });
          }

          return created;
        });
        return toWasteRequest(row);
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
    const where: Prisma.WasteRequestWhereInput = {
      organizationId,
      deletedAt: null,
      ...(query.status === 'PENDIENTE_PROGRAMACION'
        ? { status: 'PROGRAMADA' as const, pendienteDeProgramacion: true }
        : query.status === 'PROGRAMADA'
          ? { status: 'PROGRAMADA' as const, pendienteDeProgramacion: false }
          : query.status === 'PENDIENTE_VALIDACION_CREACION'
            ? {
                status: 'BLOQUEADA' as const,
                clientId: null,
                carteraCheckFailed: { not: true },
              }
            : query.status === 'BLOQUEADA'
              ? {
                  status: 'BLOQUEADA' as const,
                  OR: [
                    { clientId: { not: null } },
                    { carteraCheckFailed: true },
                  ],
                }
              : query.status
                ? { status: query.status }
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
        ? { items: { some: { treatmentId: query.treatmentId } } }
        : {}),
      ...(query.wasteTypeId
        ? { items: { some: { wasteTypeId: query.wasteTypeId } } }
        : {}),
      ...(query.clientStatus === 'NEW'
        ? { clientId: null }
        : query.clientStatus === 'EXISTING'
          ? { clientId: { not: null } }
          : {}),
      ...(query.assignedMemberId
        ? { assignedMemberId: query.assignedMemberId }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.wasteRequest.findMany({
        where,
        include: wasteRequestInclude,
        orderBy: { submittedAt: 'desc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.wasteRequest.count({ where }),
    ]);

    return { items: rows.map(toWasteRequest), total };
  }

  async findById(id: string): Promise<WasteRequest | null> {
    const row = await this.prisma.wasteRequest.findUnique({
      where: { id, deletedAt: null },
      include: wasteRequestInclude,
    });
    return row ? toWasteRequest(row) : null;
  }

  async update(id: string, data: WasteRequestToUpdate): Promise<WasteRequest> {
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.wasteRequestItem.deleteMany({ where: { wasteRequestId: id } });
      return tx.wasteRequest.update({
        where: { id, deletedAt: null },
        include: wasteRequestInclude,
        data: {
          requesterDocumentTypeId: data.requesterDocumentTypeId,
          requesterDocumentNumber: normalizeDocumentNumber(
            data.requesterDocumentNumber,
          ),
          requesterRut: data.requesterRut ?? null,
          requesterName: data.requesterName,
          requesterEmail: data.requesterEmail,
          requesterPhone: data.requesterPhone,
          isPublicUtility: data.isPublicUtility,
          nuapCode: data.nuapCode,
          contractType: data.contractType,
          isWasteGenerator: data.isWasteGenerator,
          wasteGeneratorName: data.wasteGeneratorName,
          requiresTransport: data.requiresTransport,
          vehicleTypeId: data.vehicleTypeId,
          manualTrips: data.manualTrips,
          tripsCount: data.tripsCount,
          tarifaVehiculoId: data.tarifaVehiculoId,
          vehicleTariffValue: data.vehicleTariffValue,
          transportValue: data.transportValue,
          pickupAddress: data.pickupAddress,
          pickupDepartment: data.pickupDepartment,
          pickupCity: data.pickupCity,
          pickupLat: data.pickupLat,
          pickupLng: data.pickupLng,
          pickupFrequencyId: data.pickupFrequencyId,
          pickupStartDate: data.pickupStartDate
            ? parseDateOnly(data.pickupStartDate)
            : null,
          pickupWeekdays: data.pickupWeekdays,
          observations: data.observations,
          dataProcessingAccepted: data.dataProcessingAccepted,
          paymentTerms: data.paymentTerms,
          creditStudyAuthorized: data.creditStudyAuthorized,
          items: {
            create: data.items.map((item) => ({
              wasteTypeId: item.wasteTypeId,
              approximateQuantity: item.approximateQuantity,
              measurementUnitId: item.measurementUnitId,
              tarifaResiduoId: item.tarifaResiduoId,
              tariffValue: item.tariffValue,
              lineValue: item.lineValue,
              treatmentId: item.treatmentId,
              disposalSiteId: item.disposalSiteId,
            })),
          },
        },
      });
    });
    return toWasteRequest(row);
  }

  async updateStatus(
    id: string,
    data: WasteRequestStatusUpdate,
  ): Promise<WasteRequest> {
    const row = await this.prisma.wasteRequest.update({
      where: { id },
      include: wasteRequestInclude,
      data: {
        status: data.status,
        statusReason: data.statusReason,
        statusChangedAt: data.statusChangedAt,
        statusChangedBy: data.statusChangedBy,
        ...(data.clientId !== undefined ? { clientId: data.clientId } : {}),
        ...(data.carteraHasOverdue !== undefined
          ? { carteraHasOverdue: data.carteraHasOverdue }
          : {}),
        ...(data.carteraCheckFailed !== undefined
          ? { carteraCheckFailed: data.carteraCheckFailed }
          : {}),
        ...(data.carteraCheckedAt !== undefined
          ? { carteraCheckedAt: data.carteraCheckedAt }
          : {}),
        ...(data.carteraOverdueApproved !== undefined
          ? { carteraOverdueApproved: data.carteraOverdueApproved }
          : {}),
        ...(data.assignedMemberId !== undefined
          ? { assignedMemberId: data.assignedMemberId }
          : {}),
        ...(data.pendienteDeProgramacion !== undefined
          ? { pendienteDeProgramacion: data.pendienteDeProgramacion }
          : {}),
        ...(data.quotedValue !== undefined
          ? { quotedValue: data.quotedValue }
          : {}),
        ...(data.quoteObservations !== undefined
          ? { quoteObservations: data.quoteObservations }
          : {}),
        ...(data.quoteToken !== undefined
          ? { quoteToken: data.quoteToken }
          : {}),
        ...(data.quoteTokenExpiresAt !== undefined
          ? { quoteTokenExpiresAt: data.quoteTokenExpiresAt }
          : {}),
        ...(data.quoteRespondedAt !== undefined
          ? { quoteRespondedAt: data.quoteRespondedAt }
          : {}),
        ...(data.scheduledVehicleId !== undefined
          ? { scheduledVehicleId: data.scheduledVehicleId }
          : {}),
        ...(data.scheduledDriverName !== undefined
          ? { scheduledDriverName: data.scheduledDriverName }
          : {}),
        ...(data.scheduledPickupDate !== undefined
          ? { scheduledPickupDate: data.scheduledPickupDate }
          : {}),
        ...(data.scheduledPickupTime !== undefined
          ? { scheduledPickupTime: data.scheduledPickupTime }
          : {}),
        ...(data.scheduledServiceId !== undefined
          ? { scheduledServiceId: data.scheduledServiceId }
          : {}),
      },
    });
    return toWasteRequest(row);
  }

  async updateCartera(
    id: string,
    data: WasteRequestCarteraUpdate,
  ): Promise<WasteRequest> {
    const row = await this.prisma.wasteRequest.update({
      where: { id },
      include: wasteRequestInclude,
      data: {
        updatedAt: data.updatedAt,
        ...(data.carteraHasOverdue !== undefined
          ? { carteraHasOverdue: data.carteraHasOverdue }
          : {}),
        ...(data.carteraCheckFailed !== undefined
          ? { carteraCheckFailed: data.carteraCheckFailed }
          : {}),
        ...(data.carteraCheckedAt !== undefined
          ? { carteraCheckedAt: data.carteraCheckedAt }
          : {}),
      },
    });
    return toWasteRequest(row);
  }

  async remove(id: string): Promise<WasteRequest> {
    const row = await this.prisma.wasteRequest.update({
      where: { id },
      include: wasteRequestInclude,
      data: { deletedAt: new Date() },
    });
    return toWasteRequest(row);
  }

  async findForClientPortal(
    accounts: ClientPortalOwnership[],
  ): Promise<WasteRequest[]> {
    if (accounts.length === 0) return [];
    const rows = await this.prisma.wasteRequest.findMany({
      where: {
        deletedAt: null,
        status: { in: ['COTIZADA', 'PROGRAMADA', 'CERRADA', 'RECHAZADA'] },
        OR: accounts.map((a) => ({
          organizationId: a.organizationId,
          clientId: a.clientId,
        })),
      },
      include: wasteRequestInclude,
      orderBy: { submittedAt: 'desc' },
    });
    return rows.map(toWasteRequest);
  }
}
