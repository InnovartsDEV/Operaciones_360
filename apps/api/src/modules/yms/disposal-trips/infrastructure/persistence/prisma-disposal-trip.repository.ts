import { vehicleLabel } from '@repo/shared';
import { Injectable } from '@nestjs/common';
import type {
  Weighing as PrismaDisposalTrip,
  WeighingEntry as PrismaDisposalTripEntry,
  Prisma,
} from '@prisma/client';
import {
  DISPOSAL_TRIP_OPEN_STATUSES,
  DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE,
  type CodeNameRef,
  type WasteTypeFlags,
  type MeasurementUnitLike,
  isHazardousWasteType,
  normalizePlate,
} from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { nextSequence } from '../../../../../common/sequence/next-sequence';
import { getOrganizationSettings } from '../../../../../lib/organization-settings';
import { allocateNetWeight } from '../../domain/net-weight-allocation';
import type {
  DisposalTrip,
  DisposalTripStatus,
} from '../../domain/entities/disposal-trip.entity';
import {
  DisposalTripConflictError,
  type AdjustTripAllocationInput,
  type AwaitingTripVehicle,
  type CatalogItemRecord,
  type DisposalTripListFilter,
  type DisposalTripRepositoryPort,
  type RegisterTripEntryInput,
  type ConfirmTripUnloadInput,
  type RegisterTripExitInput,
  type TakeOpenTripInput,
  type WeighingScaleRecord,
  type PlateVehicleRecord,
  type WeighingVehicleRecord,
} from '../../domain/ports/disposal-trip.repository.port';
import {
  WASTE_PROFILE_SELECT,
  wasteFlags,
} from '../../../../../lib/item-type-waste-profile';
import {
  ENTRY_WASTE_SELECT,
  entryWasteCreate,
  withEntryWaste,
  type EntryWasteFields,
} from '../../../../../lib/weighing-entry-waste';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const OPEN_STATUSES: DisposalTripStatus[] = [...DISPOSAL_TRIP_OPEN_STATUSES];

const ENTRY_INCLUDE = {
  wasteProfile: {
    select: {
      ...ENTRY_WASTE_SELECT,
      disposalSite: { select: { requiresUnloadConfirmation: true } },
    },
  },
} satisfies Prisma.WeighingEntryInclude;

const ENTRIES_INCLUDE = {
  entries: {
    orderBy: { createdAt: 'asc' as const },
    include: ENTRY_INCLUDE,
  },
};

export const TRIP_ALREADY_ENTERED_MESSAGE =
  'El ingreso de este viaje ya fue registrado por otro operador.';
export const TRIP_SERVICES_CHANGED_MESSAGE =
  'Los servicios del viaje cambiaron mientras registrabas el ingreso. Vuelve a consultar la placa.';
export const TRIP_ALREADY_EXITED_MESSAGE =
  'La salida de este viaje ya fue registrada o el viaje no está en planta.';
export const TRIP_CHANGED_MESSAGE =
  'El viaje cambió mientras lo editabas. Recarga e intenta de nuevo.';

type PrismaTripWithEntries = PrismaDisposalTrip & {
  entries: (PrismaDisposalTripEntry & {
    wasteProfile:
      | (EntryWasteFields & {
          disposalSite: { requiresUnloadConfirmation: boolean } | null;
        })
      | null;
  })[];
};

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: string }).code === 'P2002'
  );
}

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function decimalToNumber(value: Prisma.Decimal | null): number | null {
  return value === null ? null : value.toNumber();
}

function toDisposalTrip(row: PrismaTripWithEntries): DisposalTrip {
  return {
    id: row.id,
    organizationId: row.organizationId,
    vehicleId: row.vehicleId,
    plate: row.plate,
    driverId: row.driverId,
    serviceDate: row.serviceDate,
    tripNumber: row.tripNumber,
    ticketNumber: row.ticketNumber,
    status: row.status,
    entryScaleId: row.entryScaleId,
    entryWeight: decimalToNumber(row.entryWeight),
    entryAt: row.entryAt,
    entryByMemberId: row.entryByMemberId,
    exitScaleId: row.exitScaleId,
    exitWeight: decimalToNumber(row.exitWeight),
    exitAt: row.exitAt,
    exitByMemberId: row.exitByMemberId,
    netWeight: decimalToNumber(row.netWeight),
    tareWeight: decimalToNumber(row.tareWeight),
    netWeightMethod: row.netWeightMethod,
    unloadedAt: row.unloadedAt,
    unloadedSource: row.unloadedSource,
    unloadedByDriverId: row.unloadedByDriverId,
    unloadedByMemberId: row.unloadedByMemberId,
    observations: row.observations,
    servedRequestsCount: row.servedRequestsCount,
    dateReviewNeeded: row.dateReviewNeeded,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    entries: row.entries
      .map((raw) => ({
        flag:
          raw.wasteProfile?.disposalSite?.requiresUnloadConfirmation ?? null,
        entry: withEntryWaste(raw),
      }))
      .map(({ flag, entry }) => ({
        id: entry.id,
        organizationId: entry.organizationId,
        tripId: entry.tripId,
        scheduledServiceId: entry.scheduledServiceId,
        clientId: entry.clientId,
        generatorName: entry.generatorName,
        generatorDocument: entry.generatorDocument,
        wasteTypeId: entry.wasteTypeId,
        originId: entry.originId,
        originAddress: entry.originAddress,
        treatmentId: entry.treatmentId,
        disposalSiteId: entry.disposalSiteId,
        disposalSiteRequiresUnloadConfirmation: flag,
        manifestNumber: entry.manifestNumber,
        declaredKg: entry.declaredKg === null ? null : Number(entry.declaredKg),
        declaredKgSource: entry.declaredKgSource,
        allocatedNetWeight:
          entry.allocatedNetWeight === null
            ? null
            : Number(entry.allocatedNetWeight),
        createdAt: entry.createdAt,
      })),
  };
}

async function allocateTripNetWeightInTx(
  tx: Prisma.TransactionClient,
  tripId: string,
): Promise<void> {
  const trip = await tx.weighing.findUniqueOrThrow({
    where: { id: tripId },
    select: {
      netWeight: true,
      entries: { select: { id: true, declaredKg: true } },
    },
  });
  if (trip.netWeight === null || trip.entries.length === 0) return;
  if (trip.entries.some((entry) => entry.declaredKg === null)) return;
  const allocation = allocateNetWeight(
    Number(trip.netWeight),
    trip.entries.map((entry) => ({
      id: entry.id,
      declaredKg: Number(entry.declaredKg),
    })),
  );
  for (const [entryId, allocatedNetWeight] of allocation) {
    await tx.weighingEntry.update({
      where: { id: entryId },
      data: { allocatedNetWeight },
    });
  }
}

async function nextTicketNumber(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<number> {
  const { weighingTicket: format } = await getOrganizationSettings(
    tx,
    organizationId,
    'SEQUENCES',
  );
  return nextSequence(tx, organizationId, 'WEIGHING_TICKET', 1, {
    startAt: format.startAt,
  });
}

async function nextTripNumber(
  tx: Prisma.TransactionClient,
  organizationId: string,
  vehicleId: string,
  serviceDate: Date,
): Promise<number> {
  const last = await tx.weighing.findFirst({
    where: { organizationId, vehicleId, serviceDate },
    orderBy: { tripNumber: 'desc' },
    select: { tripNumber: true },
  });
  return (last?.tripNumber ?? 0) + 1;
}

function countPendingServices(
  tx: Prisma.TransactionClient,
  organizationId: string,
  vehicleId: string,
  serviceDate: Date,
): Promise<number> {
  return tx.tripStop.count({
    where: {
      organizationId,
      vehicleId,
      serviceDate: { lte: serviceDate },
      status: 'PENDIENTE_INGRESO',
    },
  });
}

@Injectable()
export class PrismaDisposalTripRepository implements DisposalTripRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findById(
    organizationId: string,
    id: string,
  ): Promise<DisposalTrip | null> {
    if (!isUuid(id)) return null;
    const row = await this.prisma.weighing.findFirst({
      where: { id, organizationId },
      include: ENTRIES_INCLUDE,
    });
    return row ? toDisposalTrip(row) : null;
  }

  async findFinalizedByScheduledService(
    organizationId: string,
    scheduledServiceId: string,
  ): Promise<DisposalTrip | null> {
    if (!isUuid(scheduledServiceId)) return null;
    const row = await this.prisma.weighing.findFirst({
      where: {
        organizationId,
        status: 'FINALIZADO',
        entries: { some: { scheduledServiceId } },
      },
      orderBy: [{ exitAt: 'desc' }, { createdAt: 'desc' }],
      include: ENTRIES_INCLUDE,
    });
    return row ? toDisposalTrip(row) : null;
  }

  async findWeighedByScheduledService(
    organizationId: string,
    scheduledServiceId: string,
  ): Promise<DisposalTrip | null> {
    if (!isUuid(scheduledServiceId)) return null;
    const row = await this.prisma.weighing.findFirst({
      where: {
        organizationId,
        status: { in: ['EN_PLANTA', 'FINALIZADO'] },
        entries: { some: { scheduledServiceId } },
      },
      orderBy: [{ entryAt: 'desc' }, { createdAt: 'desc' }],
      include: ENTRIES_INCLUDE,
    });
    return row ? toDisposalTrip(row) : null;
  }

  async findMany(filter: DisposalTripListFilter): Promise<DisposalTrip[]> {
    const plate = filter.plate ? normalizePlate(filter.plate) : '';
    const rows = await this.prisma.weighing.findMany({
      where: {
        organizationId: filter.organizationId,
        ...(filter.status ? { status: filter.status } : {}),
        ...(plate ? { plate: { contains: plate } } : {}),
        OR: [
          { serviceDate: filter.serviceDate },
          ...(filter.includeOpen ? [{ status: { in: OPEN_STATUSES } }] : []),
          ...(filter.exitedFrom && filter.exitedTo
            ? [
                {
                  status: 'FINALIZADO' as const,
                  exitAt: { gte: filter.exitedFrom, lt: filter.exitedTo },
                },
              ]
            : []),
        ],
      },
      orderBy: [{ serviceDate: 'desc' }, { createdAt: 'desc' }],
      include: ENTRIES_INCLUDE,
    });
    return rows.map(toDisposalTrip);
  }

  async findFinalizedInRange(
    organizationId: string,
    from: Date,
    to: Date,
  ): Promise<DisposalTrip[]> {
    const rows = await this.prisma.weighing.findMany({
      where: {
        organizationId,
        status: 'FINALIZADO',
        serviceDate: { gte: from, lte: to },
      },
      orderBy: [
        { serviceDate: 'asc' },
        { exitAt: 'asc' },
        { tripNumber: 'asc' },
      ],
      include: {
        entries: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          include: ENTRY_INCLUDE,
        },
      },
    });
    return rows.map(toDisposalTrip);
  }

  async findVehicleTypeIds(
    organizationId: string,
    vehicleIds: string[],
  ): Promise<Record<string, string | null>> {
    const uuids = [...new Set(vehicleIds)].filter(isUuid);
    if (uuids.length === 0) return {};
    const rows = await this.prisma.vehicle.findMany({
      where: { organizationId, id: { in: uuids } },
      select: { id: true, vehicleTypeId: true },
    });
    return Object.fromEntries(rows.map((row) => [row.id, row.vehicleTypeId]));
  }

  async findTreatmentNames(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, string>> {
    const uuids = [...new Set(ids)].filter(isUuid);
    if (uuids.length === 0) return {};
    const rows = await this.prisma.wasteTreatment.findMany({
      where: { organizationId, id: { in: uuids } },
      select: { id: true, name: true },
    });
    return Object.fromEntries(rows.map((row) => [row.id, row.name]));
  }

  async findDischargeConsecutives(
    organizationId: string,
    scheduledServiceIds: string[],
  ): Promise<Record<string, number>> {
    const uuids = [...new Set(scheduledServiceIds)].filter(isUuid);
    if (uuids.length === 0) return {};
    const rows = await this.prisma.stopCollection.findMany({
      where: {
        organizationId,
        scheduledServiceResult: { scheduledServiceId: { in: uuids } },
      },
      select: {
        wasteTypeId: true,
        consecutive: true,
        scheduledServiceResult: { select: { scheduledServiceId: true } },
      },
    });
    return Object.fromEntries(
      rows.map((row) => [
        `${row.scheduledServiceResult.scheduledServiceId}:${row.wasteTypeId}`,
        row.consecutive,
      ]),
    );
  }

  async findVehicle(
    organizationId: string,
    vehicleId: string,
  ): Promise<WeighingVehicleRecord | null> {
    if (!isUuid(vehicleId)) return null;
    const row = await this.prisma.vehicle.findFirst({
      where: { id: vehicleId, organizationId, deletedAt: null },
      select: {
        id: true,
        plate: true,
        internalCode: true,
        name: true,
        requiresExitWeighing: true,
        tareWeight: true,
      },
    });
    if (!row) return null;
    const { internalCode, ...rest } = row;
    return {
      ...rest,
      plate: vehicleLabel({ plate: row.plate, internalCode }),
      tareWeight: decimalToNumber(row.tareWeight),
    };
  }

  async findVehicleByPlate(
    organizationId: string,
    plate: string,
  ): Promise<PlateVehicleRecord | null> {
    const row = await this.prisma.vehicle.findFirst({
      where: { organizationId, plate, deletedAt: null },
      select: {
        id: true,
        plate: true,
        name: true,
        requiresExitWeighing: true,
        tareWeight: true,
        isActive: true,
        vehicleTypeId: true,
      },
    });
    return row
      ? {
          ...row,
          plate: vehicleLabel(row),
          tareWeight: decimalToNumber(row.tareWeight),
        }
      : null;
  }

  async findAssignedDriverIds(
    organizationId: string,
    vehicleId: string,
  ): Promise<string[]> {
    const rows = await this.prisma.vehicleAssignment.findMany({
      where: { organizationId, vehicleId, isActive: true, deletedAt: null },
      select: { driverId: true },
    });
    return rows.map((row) => row.driverId);
  }

  async findOpenTripByVehicle(
    organizationId: string,
    vehicleId: string,
  ): Promise<DisposalTrip | null> {
    const row = await this.prisma.weighing.findFirst({
      where: { organizationId, vehicleId, status: { in: OPEN_STATUSES } },
      orderBy: [{ serviceDate: 'desc' }, { createdAt: 'desc' }],
      include: ENTRIES_INCLUDE,
    });
    return row ? toDisposalTrip(row) : null;
  }

  async findLastFinalizedTrip(
    organizationId: string,
    vehicleId: string,
  ): Promise<DisposalTrip | null> {
    const row = await this.prisma.weighing.findFirst({
      where: { organizationId, vehicleId, status: 'FINALIZADO' },
      orderBy: [
        { serviceDate: 'desc' },
        { exitAt: 'desc' },
        { tripNumber: 'desc' },
      ],
      include: ENTRIES_INCLUDE,
    });
    return row ? toDisposalTrip(row) : null;
  }

  async findRecentTripsByVehicle(
    organizationId: string,
    vehicleId: string,
    take: number,
  ): Promise<DisposalTrip[]> {
    const rows = await this.prisma.weighing.findMany({
      where: { organizationId, vehicleId, status: 'FINALIZADO' },
      orderBy: [{ serviceDate: 'desc' }, { createdAt: 'desc' }],
      take,
      include: ENTRIES_INCLUDE,
    });
    return rows.map(toDisposalTrip);
  }

  async findHazardousWasteTypeIds(
    organizationId: string,
    ids: string[],
  ): Promise<string[]> {
    const uuids = [...new Set(ids)].filter(isUuid);
    if (uuids.length === 0) return [];
    const rows = await this.prisma.itemType.findMany({
      where: { organizationId, id: { in: uuids } },
      select: { id: true, wasteProfile: { select: WASTE_PROFILE_SELECT } },
    });
    return rows
      .filter((row) => isHazardousWasteType(wasteFlags(row.wasteProfile)))
      .map((row) => row.id);
  }

  async findWasteTypeFlags(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, WasteTypeFlags>> {
    const uuids = [...new Set(ids)].filter(isUuid);
    if (uuids.length === 0) return {};
    const rows = await this.prisma.itemType.findMany({
      where: { organizationId, id: { in: uuids } },
      select: { id: true, wasteProfile: { select: WASTE_PROFILE_SELECT } },
    });
    return Object.fromEntries(
      rows.map((row) => {
        const { codigoRespel, peligroso } = wasteFlags(row.wasteProfile);
        return [row.id, { id: row.id, codigoRespel, peligroso }];
      }),
    );
  }

  async findVehiclesAwaitingTrip(): Promise<AwaitingTripVehicle[]> {
    const groups = await this.prisma.tripStop.groupBy({
      by: ['organizationId', 'vehicleId', 'serviceDate'],
      where: { status: 'PENDIENTE_INGRESO' },
    });
    if (groups.length === 0) return [];
    const open = await this.prisma.weighing.findMany({
      where: {
        status: { in: OPEN_STATUSES },
        vehicleId: { in: groups.map((group) => group.vehicleId) },
      },
      select: { organizationId: true, vehicleId: true },
    });
    const openKeys = new Set(
      open.map((trip) => `${trip.organizationId}:${trip.vehicleId}`),
    );
    return groups
      .filter(
        (group) => !openKeys.has(`${group.organizationId}:${group.vehicleId}`),
      )
      .map((group) => ({
        organizationId: group.organizationId,
        vehicleId: group.vehicleId,
        serviceDate: group.serviceDate,
      }));
  }

  async takeOpenTrip(input: TakeOpenTripInput): Promise<DisposalTrip | null> {
    try {
      return await this.takeOpenTripInTransaction(input);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const row = await this.prisma.weighing.findFirst({
        where: {
          organizationId: input.organizationId,
          vehicleId: input.vehicleId,
          status: { in: OPEN_STATUSES },
        },
        include: ENTRIES_INCLUDE,
      });
      return row ? toDisposalTrip(row) : null;
    }
  }

  private async takeOpenTripInTransaction(
    input: TakeOpenTripInput,
  ): Promise<DisposalTrip | null> {
    const row = await this.prisma.$transaction(async (tx) => {
      const open = await tx.weighing.findFirst({
        where: {
          organizationId: input.organizationId,
          vehicleId: input.vehicleId,
          status: { in: OPEN_STATUSES },
        },
        include: ENTRIES_INCLUDE,
      });

      if (open) {
        const isStalePlaceholder =
          open.status === 'PENDIENTE_INGRESO' &&
          open.serviceDate.getTime() < input.serviceDate.getTime();
        if (!isStalePlaceholder) {
          if (
            open.status === 'PENDIENTE_INGRESO' &&
            open.driverId !== input.driverId
          ) {
            return tx.weighing.update({
              where: { id: open.id },
              data: { driverId: input.driverId },
              include: ENTRIES_INCLUDE,
            });
          }
          return open;
        }
        const pending = await countPendingServices(
          tx,
          input.organizationId,
          input.vehicleId,
          input.serviceDate,
        );
        if (pending === 0) return open;
        return tx.weighing.update({
          where: { id: open.id },
          data: {
            serviceDate: input.serviceDate,
            tripNumber: await nextTripNumber(
              tx,
              input.organizationId,
              input.vehicleId,
              input.serviceDate,
            ),
            plate: input.plate,
            driverId: input.driverId,
          },
          include: ENTRIES_INCLUDE,
        });
      }

      const pending = await countPendingServices(
        tx,
        input.organizationId,
        input.vehicleId,
        input.serviceDate,
      );
      if (pending === 0) return null;

      return tx.weighing.create({
        data: {
          organizationId: input.organizationId,
          vehicleId: input.vehicleId,
          plate: input.plate,
          driverId: input.driverId,
          serviceDate: input.serviceDate,
          tripNumber: await nextTripNumber(
            tx,
            input.organizationId,
            input.vehicleId,
            input.serviceDate,
          ),
          status: 'PENDIENTE_INGRESO',
        },
        include: ENTRIES_INCLUDE,
      });
    });
    return row ? toDisposalTrip(row) : null;
  }

  async findScale(
    organizationId: string,
    scaleId: string,
  ): Promise<WeighingScaleRecord | null> {
    if (!isUuid(scaleId)) return null;
    return this.prisma.scale.findFirst({
      where: { id: scaleId, organizationId, deletedAt: null },
      select: {
        id: true,
        maxCapacity: true,
        active: true,
      },
    });
  }

  async findMemberId(
    organizationId: string,
    userId: string,
  ): Promise<string | null> {
    const member = await this.prisma.member.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: { id: true },
    });
    return member?.id ?? null;
  }

  async findParameterNames(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, string>> {
    const uuids = [...new Set(ids)].filter(isUuid);
    if (uuids.length === 0) return {};
    const [parameters, wasteTypes] = await Promise.all([
      this.prisma.parameter.findMany({
        where: { organizationId, id: { in: uuids } },
        select: { id: true, name: true },
      }),
      this.prisma.itemType.findMany({
        where: { organizationId, id: { in: uuids } },
        select: { id: true, name: true },
      }),
    ]);
    return Object.fromEntries(
      [...parameters, ...wasteTypes].map((row) => [row.id, row.name]),
    );
  }

  async findMeasurementUnits(
    organizationId: string,
    ids: string[],
  ): Promise<MeasurementUnitLike[]> {
    const uuids = [...new Set(ids)].filter(isUuid);
    if (uuids.length === 0) return [];
    const rows = await this.prisma.parameter.findMany({
      where: { organizationId, id: { in: uuids } },
      select: { id: true, attributes: true },
    });
    return rows.map((row) => ({
      id: row.id,
      attributes:
        row.attributes && typeof row.attributes === 'object'
          ? (row.attributes as Record<string, unknown>)
          : null,
    }));
  }

  async findDisposalSites(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, CodeNameRef>> {
    const uuids = [...new Set(ids)].filter(isUuid);
    if (uuids.length === 0) return {};
    const rows = await this.prisma.location.findMany({
      where: { organizationId, id: { in: uuids } },
      select: { id: true, code: true, name: true },
    });
    return Object.fromEntries(rows.map((row) => [row.id, row]));
  }

  async findDisposalSiteUnloadFlags(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, boolean>> {
    const uuids = [...new Set(ids)].filter(isUuid);
    if (uuids.length === 0) return {};
    const rows = await this.prisma.location.findMany({
      where: { organizationId, id: { in: uuids } },
      select: { id: true, requiresUnloadConfirmation: true },
    });
    return Object.fromEntries(
      rows.map((row) => [row.id, row.requiresUnloadConfirmation]),
    );
  }

  findOrigins(organizationId: string): Promise<CatalogItemRecord[]> {
    return this.prisma.parameter.findMany({
      where: {
        organizationId,
        active: true,
        deletedAt: null,
        parameterType: {
          code: DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE,
          deletedAt: null,
        },
      },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async findDriverNames(
    organizationId: string,
    ids: string[],
  ): Promise<Record<string, string>> {
    const uuids = [...new Set(ids)].filter(isUuid);
    if (uuids.length === 0) return {};
    const rows = await this.prisma.driver.findMany({
      where: { organizationId, id: { in: uuids } },
      select: { id: true, name: true },
    });
    return Object.fromEntries(rows.map((row) => [row.id, row.name]));
  }

  async registerEntry(input: RegisterTripEntryInput): Promise<DisposalTrip> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const trip = await tx.weighing.updateMany({
          where: {
            id: input.tripId,
            organizationId: input.organizationId,
            status: 'PENDIENTE_INGRESO',
          },
          data: {
            status: 'EN_PLANTA',
            ticketNumber: await nextTicketNumber(tx, input.organizationId),
            entryScaleId: input.scaleId,
            entryWeight: input.weight,
            entryAt: input.entryAt,
            entryByMemberId: input.memberId,
            observations: input.observations,
            servedRequestsCount: input.servedRequestsCount,
            tareWeight: input.tareWeight,
            netWeight: input.netWeight,
            netWeightMethod: input.netWeightMethod,
            ...(input.finalizeWithoutUnload
              ? {
                  status: 'FINALIZADO' as const,
                  exitAt: input.entryAt,
                  unloadedAt: input.entryAt,
                  unloadedSource: 'SISTEMA' as const,
                }
              : {}),
          },
        });
        if (trip.count === 0) {
          throw new DisposalTripConflictError(TRIP_ALREADY_ENTERED_MESSAGE);
        }

        const services = await tx.tripStop.updateMany({
          where: {
            id: { in: input.serviceIds },
            organizationId: input.organizationId,
            status: 'PENDIENTE_INGRESO',
          },
          data: { status: 'EJECUTADO' },
        });
        if (services.count !== input.serviceIds.length) {
          throw new DisposalTripConflictError(TRIP_SERVICES_CHANGED_MESSAGE);
        }

        const created = await tx.weighingEntry.createManyAndReturn({
          data: input.entries.map((entry) => ({
            organizationId: input.organizationId,
            tripId: input.tripId,
            scheduledServiceId: entry.scheduledServiceId,
            clientId: entry.clientId,
            wasteTypeId: entry.wasteTypeId,
            originAddress: entry.originAddress,
            declaredKg: entry.declaredKg,
            declaredKgSource: entry.declaredKgSource,
          })),
          select: { id: true, scheduledServiceId: true, wasteTypeId: true },
        });
        const entryIds = new Map(
          created.map((row) => [
            `${row.scheduledServiceId}|${row.wasteTypeId}`,
            row.id,
          ]),
        );
        await tx.weighingEntryWaste.createMany({
          data: input.entries.map((entry) =>
            entryWasteCreate(
              entryIds.get(`${entry.scheduledServiceId}|${entry.wasteTypeId}`)!,
              {
                generatorId: entry.generatorId,
                generatorName: entry.generatorName,
                generatorDocument: entry.generatorDocument,
                originId: entry.originId,
                treatmentId: entry.treatmentId,
                disposalSiteId: entry.disposalSiteId,
                manifestNumber: entry.manifestNumber,
              },
            ),
          ),
        });

        if (input.finalizeWithoutUnload) {
          await allocateTripNetWeightInTx(tx, input.tripId);
        }

        return tx.weighing.findUniqueOrThrow({
          where: { id: input.tripId },
          include: ENTRIES_INCLUDE,
        });
      });
      return toDisposalTrip(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DisposalTripConflictError(TRIP_ALREADY_ENTERED_MESSAGE);
      }
      throw error;
    }
  }

  async registerExit(input: RegisterTripExitInput): Promise<DisposalTrip> {
    const row = await this.prisma.$transaction(async (tx) => {
      const trip = await tx.weighing.updateMany({
        where: {
          id: input.tripId,
          organizationId: input.organizationId,
          status: 'EN_PLANTA',
          ...(input.autoUnload ? {} : { unloadedAt: { not: null } }),
        },
        data: {
          status: 'FINALIZADO',
          exitScaleId: input.scaleId,
          exitWeight: input.weight,
          exitAt: input.exitAt,
          dateReviewNeeded: input.dateReviewNeeded,
          exitByMemberId: input.memberId,
          netWeight: input.netWeight,
          ...(input.observations !== null
            ? { observations: input.observations }
            : {}),
        },
      });
      if (trip.count === 0) {
        throw new DisposalTripConflictError(TRIP_ALREADY_EXITED_MESSAGE);
      }
      if (input.autoUnload) {
        await tx.weighing.updateMany({
          where: { id: input.tripId, unloadedAt: null },
          data: { unloadedAt: input.exitAt, unloadedSource: 'SISTEMA' },
        });
      }
      await tx.vehicle.updateMany({
        where: { id: input.vehicleId, tareWeight: null },
        data: { tareWeight: input.weight },
      });
      await allocateTripNetWeightInTx(tx, input.tripId);
      return tx.weighing.findUniqueOrThrow({
        where: { id: input.tripId },
        include: ENTRIES_INCLUDE,
      });
    });
    return toDisposalTrip(row);
  }

  async confirmUnload(
    input: ConfirmTripUnloadInput,
  ): Promise<DisposalTrip | null> {
    const row = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.weighing.updateMany({
        where: {
          id: input.tripId,
          organizationId: input.organizationId,
          status: 'EN_PLANTA',
          unloadedAt: null,
        },
        data: {
          unloadedAt: input.unloadedAt,
          unloadedSource: input.source,
          unloadedByDriverId: input.driverId,
          unloadedByMemberId: input.memberId,
          unloadLat: input.lat,
          unloadLng: input.lng,
          ...(input.finalize
            ? { status: 'FINALIZADO' as const, exitAt: input.unloadedAt }
            : {}),
        },
      });
      if (updated.count === 0) return null;
      if (input.finalize) await allocateTripNetWeightInTx(tx, input.tripId);
      return tx.weighing.findUniqueOrThrow({
        where: { id: input.tripId },
        include: ENTRIES_INCLUDE,
      });
    });
    return row ? toDisposalTrip(row) : null;
  }

  async adjustAllocation(
    input: AdjustTripAllocationInput,
  ): Promise<DisposalTrip> {
    const row = await this.prisma.$transaction(async (tx) => {
      const touched = await tx.weighing.updateMany({
        where: {
          id: input.tripId,
          organizationId: input.organizationId,
          status: 'FINALIZADO',
          updatedAt: input.expectedUpdatedAt,
        },
        data: { updatedAt: new Date() },
      });
      if (touched.count === 0) {
        throw new DisposalTripConflictError(TRIP_CHANGED_MESSAGE);
      }
      for (const entry of input.entries) {
        const updated = await tx.weighingEntry.updateMany({
          where: {
            id: entry.entryId,
            tripId: input.tripId,
            organizationId: input.organizationId,
          },
          data: { allocatedNetWeight: entry.allocatedNetWeight },
        });
        if (updated.count === 0) {
          throw new DisposalTripConflictError(TRIP_CHANGED_MESSAGE);
        }
      }
      return tx.weighing.findUniqueOrThrow({
        where: { id: input.tripId },
        include: ENTRIES_INCLUDE,
      });
    });
    return toDisposalTrip(row);
  }

  async ensureTicketNumber(
    organizationId: string,
    tripId: string,
  ): Promise<number> {
    return this.prisma.$transaction(async (tx) => {
      const trip = await tx.weighing.findFirst({
        where: { id: tripId, organizationId },
        select: { ticketNumber: true },
      });
      if (!trip) {
        throw new DisposalTripConflictError('Viaje no encontrado.');
      }
      if (trip.ticketNumber !== null) return trip.ticketNumber;
      const ticketNumber = await nextTicketNumber(tx, organizationId);
      const updated = await tx.weighing.updateMany({
        where: { id: tripId, organizationId, ticketNumber: null },
        data: { ticketNumber },
      });
      if (updated.count === 0) {
        throw new DisposalTripConflictError(
          'El número de tiquete ya fue asignado, vuelve a intentarlo.',
        );
      }
      return ticketNumber;
    });
  }
}
