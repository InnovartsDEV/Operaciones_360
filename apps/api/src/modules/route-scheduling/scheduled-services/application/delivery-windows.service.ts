import { vehicleLabel } from '@repo/shared';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE,
  DELIVERY_WINDOW_NOT_CHANGEABLE_MESSAGE,
  deliveryWindowBeforeStartReason,
  deliveryWindowOutsideHoursReason,
  deliveryWindowOverlapMessage,
  type ClientDeliveryWindow,
  type DeliveryWindowStatus,
} from '@repo/shared';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import { PrismaService } from '../../../prisma/prisma.service';
import { ScheduledServiceNumberService } from '../../fixed-routes/application/scheduled-service-number.service';
import { upsertResultInTx } from '../../fixed-routes/infrastructure/persistence/prisma-scheduled-service-result.repository';
import { nextRequestSequence } from '../../fixed-routes/infrastructure/persistence/request-sequence';
import { ClientDeliveriesService } from './client-deliveries.service';

export type DeliveryWindowWasteInput = {
  wasteTypeId: string;
  quantity: number | null;
  measurementUnitId: string | null;
};

export type DeliveryWindowRangeInput = {
  vehicleId: string;
  driverId: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
};

export type DeliveryWindowInput = DeliveryWindowRangeInput & {
  wastes: DeliveryWindowWasteInput[];
};

export type CreateDeliveryWindowsInput = {
  organizationId: string;
  clientId: string;
  externalRequestId: string;
  label: string | null;
  windows: DeliveryWindowInput[];
  replaces?: { windowId: string; reason: string; userId: string | null };
};

export type CreatedDeliveryWindow = {
  id: string;
  vehicleId: string;
  vehiclePlate: string;
  startDate: string;
};

const WINDOW_INCLUDE = {
  wastes: true,
  vehicle: { select: { plate: true, internalCode: true } },
  driver: { select: { name: true } },
} satisfies Prisma.ClientDeliveryWindowInclude;

export type DeliveryWindowRow = Prisma.ClientDeliveryWindowGetPayload<{
  include: typeof WINDOW_INCLUDE;
}>;

const BOGOTA_TIME_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Bogota',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const MAX_ARRIVAL_ATTEMPTS = 3;

function dateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function isoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function bogotaTimeOf(at: Date): string {
  return BOGOTA_TIME_FORMATTER.format(at);
}

export function deliveryWindowOutsideReason(
  window: {
    startDate: Date;
    startTime: string;
    endTime: string;
  },
  at: Date,
): string | null {
  const today = isoDate(bogotaTodayDate(at));
  const startDate = isoDate(window.startDate);
  if (today < startDate) return deliveryWindowBeforeStartReason(startDate);
  const time = bogotaTimeOf(at);
  if (time < window.startTime || time > window.endTime) {
    return deliveryWindowOutsideHoursReason(window.startTime, window.endTime);
  }
  return null;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class DeliveryWindowsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clientDeliveries: ClientDeliveriesService,
    private readonly serviceNumbers: ScheduledServiceNumberService,
  ) {}

  todayIso(): string {
    return isoDate(bogotaTodayDate());
  }

  async assertFleet(
    organizationId: string,
    clientId: string,
    vehicleId: string,
    driverId: string,
  ): Promise<{ plate: string }> {
    const { vehicle, driver } =
      await this.clientDeliveries.assertFleetOwnership(
        organizationId,
        clientId,
        vehicleId,
        driverId,
      );
    if (!driver) {
      throw new BadRequestException('Selecciona el conductor de la entrega.');
    }
    return { plate: vehicleLabel(vehicle) };
  }

  async assertNoOverlap(
    organizationId: string,
    window: Pick<
      DeliveryWindowRangeInput,
      'vehicleId' | 'startDate' | 'endDate'
    >,
    excludeIds: string[] = [],
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<void> {
    const today = this.todayIso();
    const overlapping = await client.clientDeliveryWindow.findFirst({
      where: {
        organizationId,
        vehicleId: window.vehicleId,
        status: 'ACTIVA',
        id: { notIn: excludeIds },
        endDate: { gte: dateOnly(today) },
        startDate: { lte: dateOnly(window.endDate) },
        AND: [{ endDate: { gte: dateOnly(window.startDate) } }],
      },
      include: { vehicle: { select: { plate: true, internalCode: true } } },
      orderBy: { startDate: 'asc' },
    });
    if (overlapping) {
      throw new ConflictException(
        deliveryWindowOverlapMessage(
          vehicleLabel(overlapping.vehicle),
          isoDate(overlapping.startDate),
          isoDate(overlapping.endDate),
        ),
      );
    }
  }

  async create(
    input: CreateDeliveryWindowsInput,
  ): Promise<CreatedDeliveryWindow[]> {
    const plates = new Map<string, string>();
    for (const window of input.windows) {
      const { plate } = await this.assertFleet(
        input.organizationId,
        input.clientId,
        window.vehicleId,
        window.driverId,
      );
      plates.set(window.vehicleId, plate);
    }
    const seen = new Map<string, DeliveryWindowInput>();
    for (const window of input.windows) {
      const previous = seen.get(window.vehicleId);
      if (
        previous &&
        previous.startDate <= window.endDate &&
        window.startDate <= previous.endDate
      ) {
        throw new ConflictException(
          deliveryWindowOverlapMessage(
            plates.get(window.vehicleId) ?? '',
            previous.startDate,
            previous.endDate,
          ),
        );
      }
      seen.set(window.vehicleId, window);
    }
    return this.prisma.$transaction(async (tx) => {
      const excludeIds: string[] = [];
      if (input.replaces) {
        const replaced = await tx.clientDeliveryWindow.updateMany({
          where: {
            id: input.replaces.windowId,
            organizationId: input.organizationId,
            status: 'ACTIVA',
          },
          data: {
            status: 'CANCELADA',
            closedAt: new Date(),
            closedReason: input.replaces.reason,
            closedByUserId: input.replaces.userId,
          },
        });
        if (replaced.count === 0) {
          throw new ConflictException(DELIVERY_PROPOSAL_NOT_CHANGEABLE_MESSAGE);
        }
        excludeIds.push(input.replaces.windowId);
      }
      await this.lockVehicles(
        tx,
        input.windows.map((window) => window.vehicleId),
      );
      const created: CreatedDeliveryWindow[] = [];
      for (const window of input.windows) {
        await this.assertNoOverlap(
          input.organizationId,
          window,
          excludeIds,
          tx,
        );
        const row = await tx.clientDeliveryWindow.create({
          data: {
            organizationId: input.organizationId,
            externalRequestId: input.externalRequestId,
            label: input.label,
            clientId: input.clientId,
            vehicleId: window.vehicleId,
            driverId: window.driverId,
            startDate: dateOnly(window.startDate),
            endDate: dateOnly(window.endDate),
            startTime: window.startTime,
            endTime: window.endTime,
            wastes: {
              create: window.wastes.map((waste) => ({
                wasteTypeId: waste.wasteTypeId,
                declaredQuantity: waste.quantity,
                measurementUnitId: waste.measurementUnitId,
              })),
            },
          },
          select: { id: true },
        });
        created.push({
          id: row.id,
          vehicleId: window.vehicleId,
          vehiclePlate: plates.get(window.vehicleId) ?? '',
          startDate: window.startDate,
        });
      }
      return created;
    });
  }

  async update(
    organizationId: string,
    windowId: string,
    input: DeliveryWindowRangeInput,
  ): Promise<DeliveryWindowRow> {
    const current = await this.requireWindow(organizationId, windowId);
    if (current.status !== 'ACTIVA') {
      throw new ConflictException(DELIVERY_WINDOW_NOT_CHANGEABLE_MESSAGE);
    }
    await this.assertFleet(
      organizationId,
      current.clientId,
      input.vehicleId,
      input.driverId,
    );
    await this.prisma.$transaction(async (tx) => {
      await this.lockVehicles(tx, [input.vehicleId, current.vehicleId]);
      await this.assertNoOverlap(organizationId, input, [current.id], tx);
      const updated = await tx.clientDeliveryWindow.updateMany({
        where: { id: current.id, status: 'ACTIVA' },
        data: {
          vehicleId: input.vehicleId,
          driverId: input.driverId,
          startDate: dateOnly(input.startDate),
          endDate: dateOnly(input.endDate),
          startTime: input.startTime,
          endTime: input.endTime,
        },
      });
      if (updated.count === 0) {
        throw new ConflictException(DELIVERY_WINDOW_NOT_CHANGEABLE_MESSAGE);
      }
    });
    return this.requireWindow(organizationId, windowId);
  }

  async cancel(
    organizationId: string,
    windowId: string,
    reason: string,
    userId: string | null,
  ): Promise<DeliveryWindowRow> {
    const closed = await this.close(
      organizationId,
      windowId,
      'CANCELADA',
      reason,
      userId,
    );
    if (!closed) {
      throw new ConflictException(DELIVERY_WINDOW_NOT_CHANGEABLE_MESSAGE);
    }
    return this.requireWindow(organizationId, windowId);
  }

  async close(
    organizationId: string,
    windowId: string,
    status: Exclude<DeliveryWindowStatus, 'ACTIVA'>,
    reason: string,
    userId: string | null,
  ): Promise<boolean> {
    const { count } = await this.prisma.clientDeliveryWindow.updateMany({
      where: { id: windowId, organizationId, status: 'ACTIVA' },
      data: {
        status,
        closedAt: new Date(),
        closedReason: reason,
        closedByUserId: userId,
      },
    });
    return count > 0;
  }

  async closeActiveForRequest(
    organizationId: string,
    externalRequestId: string,
    status: Exclude<DeliveryWindowStatus, 'ACTIVA'>,
    reason: string,
    userId: string | null,
  ): Promise<number> {
    const { count } = await this.prisma.clientDeliveryWindow.updateMany({
      where: { organizationId, externalRequestId, status: 'ACTIVA' },
      data: {
        status,
        closedAt: new Date(),
        closedReason: reason,
        closedByUserId: userId,
      },
    });
    return count;
  }

  async findWindow(
    organizationId: string,
    windowId: string,
  ): Promise<DeliveryWindowRow | null> {
    return this.prisma.clientDeliveryWindow.findFirst({
      where: { id: windowId, organizationId },
      include: WINDOW_INCLUDE,
    });
  }

  async requireWindow(
    organizationId: string,
    windowId: string,
  ): Promise<DeliveryWindowRow> {
    const row = await this.findWindow(organizationId, windowId);
    if (!row) throw new NotFoundException('Franja de ingreso no encontrada.');
    return row;
  }

  async findVigenteForVehicle(
    organizationId: string,
    vehicleId: string,
    today: string = this.todayIso(),
  ): Promise<DeliveryWindowRow | null> {
    return this.prisma.clientDeliveryWindow.findFirst({
      where: {
        organizationId,
        vehicleId,
        status: 'ACTIVA',
        endDate: { gte: dateOnly(today) },
      },
      include: WINDOW_INCLUDE,
      orderBy: { startDate: 'asc' },
    });
  }

  async findVigenteForRequest(
    organizationId: string,
    externalRequestId: string,
    today: string = this.todayIso(),
  ): Promise<DeliveryWindowRow[]> {
    return this.prisma.clientDeliveryWindow.findMany({
      where: {
        organizationId,
        externalRequestId,
        status: 'ACTIVA',
        endDate: { gte: dateOnly(today) },
      },
      include: WINDOW_INCLUDE,
      orderBy: { startDate: 'asc' },
    });
  }

  async findExpiredActive(today: string): Promise<DeliveryWindowRow[]> {
    return this.prisma.clientDeliveryWindow.findMany({
      where: { status: 'ACTIVA', endDate: { lt: dateOnly(today) } },
      include: WINDOW_INCLUDE,
      orderBy: { endDate: 'asc' },
    });
  }

  async listForRequest(
    organizationId: string,
    externalRequestId: string,
  ): Promise<ClientDeliveryWindow[]> {
    const rows = await this.prisma.clientDeliveryWindow.findMany({
      where: { organizationId, externalRequestId },
      include: {
        vehicle: { select: { plate: true, internalCode: true } },
        driver: { select: { name: true } },
        wastes: { include: { wasteType: { select: { name: true } } } },
        replacementProposals: {
          where: { status: 'PENDIENTE' },
          select: { id: true },
        },
        services: {
          where: { status: { not: 'CANCELADO' } },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            serviceNumber: true,
            serviceDate: true,
            arrivedAt: true,
            outsideWindow: true,
            disposalTripEntries: {
              select: {
                allocatedNetWeight: true,
                trip: { select: { id: true, ticketNumber: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    if (rows.length === 0) return [];
    const unitIds = [
      ...new Set(
        rows.flatMap((row) =>
          row.wastes
            .map((waste) => waste.measurementUnitId)
            .filter((id): id is string => !!id),
        ),
      ),
    ];
    const units =
      unitIds.length > 0
        ? await this.prisma.parameter.findMany({
            where: { id: { in: unitIds } },
            select: { id: true, name: true },
          })
        : [];
    const unitNames = new Map(units.map((unit) => [unit.id, unit.name]));
    return rows.map((row) => {
      const entries = row.services.map((service) => {
        const allocated = service.disposalTripEntries.filter(
          (entry) => entry.allocatedNetWeight !== null,
        );
        const trip = service.disposalTripEntries[0]?.trip ?? null;
        return {
          scheduledServiceId: service.id,
          serviceNumber: service.serviceNumber,
          serviceDate: isoDate(service.serviceDate),
          arrivedAt: service.arrivedAt?.toISOString() ?? null,
          tripId: trip?.id ?? null,
          ticketNumber: trip?.ticketNumber ?? null,
          allocatedKg:
            allocated.length > 0
              ? Math.round(
                  allocated.reduce(
                    (sum, entry) => sum + Number(entry.allocatedNetWeight),
                    0,
                  ) * 100,
                ) / 100
              : null,
          outsideWindow: service.outsideWindow,
        };
      });
      return {
        id: row.id,
        externalRequestId: row.externalRequestId,
        requestFolio: row.label,
        clientId: row.clientId,
        vehicleId: row.vehicleId,
        vehiclePlate: vehicleLabel(row.vehicle),
        driverId: row.driverId,
        driverName: row.driver.name,
        startDate: isoDate(row.startDate),
        endDate: isoDate(row.endDate),
        startTime: row.startTime,
        endTime: row.endTime,
        status: row.status,
        closedAt: row.closedAt?.toISOString() ?? null,
        closedReason: row.closedReason,
        changeInReview: row.replacementProposals.length > 0,
        wastes: row.wastes.map((waste) => ({
          wasteTypeId: waste.wasteTypeId,
          wasteTypeName: waste.wasteType.name,
          quantity:
            waste.declaredQuantity === null
              ? null
              : Number(waste.declaredQuantity),
          measurementUnitId: waste.measurementUnitId,
          measurementUnitName: waste.measurementUnitId
            ? (unitNames.get(waste.measurementUnitId) ?? null)
            : null,
        })),
        entries,
        deliveredKg:
          Math.round(
            entries.reduce((sum, entry) => sum + (entry.allocatedKg ?? 0), 0) *
              100,
          ) / 100,
        createdAt: row.createdAt.toISOString(),
      };
    });
  }

  async countEntries(windowId: string): Promise<number> {
    return this.prisma.scheduledService.count({
      where: { deliveryWindowId: windowId, status: { not: 'CANCELADO' } },
    });
  }

  async createArrivalService(input: {
    window: DeliveryWindowRow;
    at: Date;
    userId: string;
    manifestNumber: string | null;
  }): Promise<{ serviceId: string; outsideWindow: boolean }> {
    const { window, at } = input;
    const outsideWindow = deliveryWindowOutsideReason(window, at) !== null;
    for (let attempt = 1; ; attempt++) {
      try {
        const serviceId = await this.prisma.$transaction(async (tx) => {
          await this.lockVehicles(tx, [window.vehicleId]);
          const pending = await tx.scheduledService.count({
            where: {
              organizationId: window.organizationId,
              vehicleId: window.vehicleId,
              isClientDelivery: true,
              status: 'PENDIENTE_INGRESO',
            },
          });
          if (pending > 0) {
            throw new BadRequestException('La llegada ya fue registrada.');
          }
          const serviceNumber = await this.serviceNumbers.next(
            tx,
            window.organizationId,
          );
          const requestSequence = await nextRequestSequence(
            tx,
            window.externalRequestId,
          );
          const service = await tx.scheduledService.create({
            data: {
              organizationId: window.organizationId,
              sourceType: 'AD_HOC',
              status: 'PENDIENTE_INGRESO',
              priority: 'MEDIA',
              vehicleId: window.vehicleId,
              clientId: window.clientId,
              driverId: window.driverId,
              driverName: window.driver.name,
              serviceDate: bogotaTodayDate(at),
              pickupTime: bogotaTimeOf(at),
              label: window.label,
              serviceNumber,
              isClientDelivery: true,
              externalRequestId: window.externalRequestId,
              requestSequence,
              deliveryWindowId: window.id,
              outsideWindow,
              arrivedAt: at,
              completedAt: at,
              completedByDriverId: window.driverId,
              wasteTypes: {
                create: window.wastes.map((waste) => ({
                  organizationId: window.organizationId,
                  wasteTypeId: waste.wasteTypeId,
                  declaredQuantity: waste.declaredQuantity,
                  measurementUnitId: waste.measurementUnitId,
                })),
              },
            },
            select: { id: true },
          });
          await upsertResultInTx(tx, {
            organizationId: window.organizationId,
            scheduledServiceId: service.id,
            executionResult: 'EJECUTADO',
            servicesAttendedCount: 1,
            discharges: window.wastes.flatMap((waste) =>
              waste.declaredQuantity && waste.measurementUnitId
                ? [
                    {
                      wasteTypeId: waste.wasteTypeId,
                      quantity: waste.declaredQuantity.toNumber(),
                      measurementUnitId: waste.measurementUnitId,
                    },
                  ]
                : [],
            ),
            recordedByUserId: input.userId,
            manifestNumber: input.manifestNumber,
          });
          return service.id;
        });
        return { serviceId, outsideWindow };
      } catch (error) {
        if (isUniqueViolation(error) && attempt < MAX_ARRIVAL_ATTEMPTS) {
          continue;
        }
        throw error;
      }
    }
  }

  private async lockVehicles(
    tx: Prisma.TransactionClient,
    vehicleIds: string[],
  ): Promise<void> {
    for (const vehicleId of [...new Set(vehicleIds)].sort()) {
      await tx.$queryRaw`SELECT id FROM vehicles WHERE id = ${vehicleId}::uuid FOR UPDATE`;
    }
  }
}
