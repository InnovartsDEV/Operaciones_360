import { Injectable } from '@nestjs/common';
import type {
  DisposalTrip as PrismaDisposalTrip,
  DisposalTripEntry as PrismaDisposalTripEntry,
  Prisma,
} from '@prisma/client';
import {
  DISPOSAL_TRIP_OPEN_STATUSES,
  DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE,
  normalizePlate,
} from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import type {
  DisposalTrip,
  DisposalTripStatus,
} from '../../domain/entities/disposal-trip.entity';
import {
  DisposalTripConflictError,
  type CatalogItemRecord,
  type DisposalTripListFilter,
  type DisposalTripRepositoryPort,
  type RegisterTripEntryInput,
  type RegisterTripExitInput,
  type TakeOpenTripInput,
  type WeighingScaleRecord,
  type WeighingVehicleRecord,
} from '../../domain/ports/disposal-trip.repository.port';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const OPEN_STATUSES: DisposalTripStatus[] = [...DISPOSAL_TRIP_OPEN_STATUSES];

const ENTRIES_INCLUDE = {
  entries: { orderBy: { createdAt: 'asc' as const } },
};

export const TRIP_ALREADY_ENTERED_MESSAGE =
  'El ingreso de este viaje ya fue registrado por otro operador.';
export const TRIP_SERVICES_CHANGED_MESSAGE =
  'Los servicios del viaje cambiaron mientras registrabas el ingreso. Vuelve a consultar la placa.';
export const TRIP_ALREADY_EXITED_MESSAGE =
  'La salida de este viaje ya fue registrada o el viaje no está en planta.';

type PrismaTripWithEntries = PrismaDisposalTrip & {
  entries: PrismaDisposalTripEntry[];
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
    disposalSiteId: row.disposalSiteId,
    serviceDate: row.serviceDate,
    tripNumber: row.tripNumber,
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
    observations: row.observations,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    entries: row.entries.map((entry) => ({
      id: entry.id,
      organizationId: entry.organizationId,
      tripId: entry.tripId,
      scheduledServiceId: entry.scheduledServiceId,
      clientId: entry.clientId,
      generatorName: entry.generatorName,
      generatorDocument: entry.generatorDocument,
      wasteTypeId: entry.wasteTypeId,
      originId: entry.originId,
      treatmentId: entry.treatmentId,
      createdAt: entry.createdAt,
    })),
  };
}

async function nextTripNumber(
  tx: Prisma.TransactionClient,
  organizationId: string,
  vehicleId: string,
  serviceDate: Date,
): Promise<number> {
  const last = await tx.disposalTrip.findFirst({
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
  return tx.scheduledService.count({
    where: {
      organizationId,
      vehicleId,
      serviceDate,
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
    const row = await this.prisma.disposalTrip.findFirst({
      where: { id, organizationId },
      include: ENTRIES_INCLUDE,
    });
    return row ? toDisposalTrip(row) : null;
  }

  async findMany(filter: DisposalTripListFilter): Promise<DisposalTrip[]> {
    const plate = filter.plate ? normalizePlate(filter.plate) : '';
    const rows = await this.prisma.disposalTrip.findMany({
      where: {
        organizationId: filter.organizationId,
        ...(filter.status ? { status: filter.status } : {}),
        ...(plate ? { plate: { contains: plate } } : {}),
        OR: [
          { serviceDate: filter.serviceDate },
          ...(filter.includeOpen ? [{ status: { in: OPEN_STATUSES } }] : []),
        ],
      },
      orderBy: [{ serviceDate: 'desc' }, { createdAt: 'desc' }],
      include: ENTRIES_INCLUDE,
    });
    return rows.map(toDisposalTrip);
  }

  async findVehiclesByPlate(
    organizationId: string,
    normalizedPlate: string,
  ): Promise<WeighingVehicleRecord[]> {
    const vehicles = await this.prisma.vehicle.findMany({
      where: { organizationId, deletedAt: null },
      select: { id: true, plate: true, name: true },
      orderBy: { createdAt: 'asc' },
    });
    return vehicles.filter(
      (vehicle) => normalizePlate(vehicle.plate) === normalizedPlate,
    );
  }

  async findVehicleIdsWithPendingWork(
    organizationId: string,
    vehicleIds: string[],
    serviceDate: Date,
  ): Promise<string[]> {
    if (vehicleIds.length === 0) return [];
    const [trips, services] = await Promise.all([
      this.prisma.disposalTrip.findMany({
        where: {
          organizationId,
          vehicleId: { in: vehicleIds },
          status: { in: OPEN_STATUSES },
        },
        select: { vehicleId: true },
      }),
      this.prisma.scheduledService.findMany({
        where: {
          organizationId,
          vehicleId: { in: vehicleIds },
          serviceDate,
          status: 'PENDIENTE_INGRESO',
        },
        select: { vehicleId: true },
      }),
    ]);
    return [
      ...new Set([
        ...trips.map((trip) => trip.vehicleId),
        ...services.map((service) => service.vehicleId),
      ]),
    ];
  }

  async takeOpenTrip(input: TakeOpenTripInput): Promise<DisposalTrip | null> {
    try {
      return await this.takeOpenTripInTransaction(input);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const row = await this.prisma.disposalTrip.findFirst({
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
      const open = await tx.disposalTrip.findFirst({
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
        if (!isStalePlaceholder) return open;
        const pending = await countPendingServices(
          tx,
          input.organizationId,
          input.vehicleId,
          input.serviceDate,
        );
        if (pending === 0) return open;
        return tx.disposalTrip.update({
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

      return tx.disposalTrip.create({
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
        disposalSiteId: true,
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
    const rows = await this.prisma.parameter.findMany({
      where: { organizationId, id: { in: uuids } },
      select: { id: true, name: true },
    });
    return Object.fromEntries(rows.map((row) => [row.id, row.name]));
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
    const rows = await this.prisma.drivers.findMany({
      where: { organizationId, id: { in: uuids } },
      select: { id: true, name: true },
    });
    return Object.fromEntries(rows.map((row) => [row.id, row.name]));
  }

  async registerEntry(input: RegisterTripEntryInput): Promise<DisposalTrip> {
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const trip = await tx.disposalTrip.updateMany({
          where: {
            id: input.tripId,
            organizationId: input.organizationId,
            status: 'PENDIENTE_INGRESO',
          },
          data: {
            status: 'EN_PLANTA',
            disposalSiteId: input.disposalSiteId,
            entryScaleId: input.scaleId,
            entryWeight: input.weight,
            entryAt: input.entryAt,
            entryByMemberId: input.memberId,
            observations: input.observations,
          },
        });
        if (trip.count === 0) {
          throw new DisposalTripConflictError(TRIP_ALREADY_ENTERED_MESSAGE);
        }

        const services = await tx.scheduledService.updateMany({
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

        await tx.disposalTripEntry.createMany({
          data: input.entries.map((entry) => ({
            organizationId: input.organizationId,
            tripId: input.tripId,
            scheduledServiceId: entry.scheduledServiceId,
            clientId: entry.clientId,
            generatorName: entry.generatorName,
            generatorDocument: entry.generatorDocument,
            wasteTypeId: entry.wasteTypeId,
            originId: entry.originId,
            treatmentId: entry.treatmentId,
          })),
        });

        return tx.disposalTrip.findUniqueOrThrow({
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
      const trip = await tx.disposalTrip.updateMany({
        where: {
          id: input.tripId,
          organizationId: input.organizationId,
          status: 'EN_PLANTA',
        },
        data: {
          status: 'FINALIZADO',
          exitScaleId: input.scaleId,
          exitWeight: input.weight,
          exitAt: input.exitAt,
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
      return tx.disposalTrip.findUniqueOrThrow({
        where: { id: input.tripId },
        include: ENTRIES_INCLUDE,
      });
    });
    return toDisposalTrip(row);
  }
}
