import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  SCHEDULED_SERVICE_COMPLETED_STATUSES,
  scheduledServiceTimeConflictMessage,
  type ScheduledServiceStatus,
} from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { VehicleAvailabilityService } from '../../availability/application/vehicle-availability.service';
import { ScheduledServiceNumberService } from '../../fixed-routes/application/scheduled-service-number.service';
import { parseServiceDate } from '../../fixed-routes/domain/parse-service-date';

const LOCKED_STATUSES: ScheduledServiceStatus[] = [
  ...SCHEDULED_SERVICE_COMPLETED_STATUSES,
  'EN_RUTA',
  'RECOLECTANDO',
];

export type ClientDeliveryWasteInput = {
  wasteTypeId: string;
  quantity: number | null;
  measurementUnitId: string | null;
};

export type ClientDeliveryInput = {
  organizationId: string;
  clientId: string;
  vehicleId: string;
  driverId: string;
  serviceDate: string;
  pickupTime: string;
  label: string | null;
  wastes: ClientDeliveryWasteInput[];
};

export type ClientDeliveryForRequestInput = ClientDeliveryInput & {
  externalRequestId: string;
};

export type AdditionalClientDeliveryInput = ClientDeliveryInput & {
  referenceWasteRequestId: string;
};

export type ClientDeliveryScheduled = {
  id: string;
  serviceNumber: string | null;
  vehicleId: string;
  vehiclePlate: string;
  driverId: string;
  driverName: string;
  serviceDate: string;
  pickupTime: string;
};

export type ClientDeliveryServiceSnapshot = {
  id: string;
  status: ScheduledServiceStatus;
  changeable: boolean;
  vehicleId: string;
  vehiclePlate: string | null;
  driverId: string | null;
  driverName: string | null;
  serviceDate: string;
  pickupTime: string | null;
  externalRequestId: string | null;
  referenceWasteRequestId: string | null;
  wastes: ClientDeliveryWasteInput[];
};

@Injectable()
export class ClientDeliveriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: VehicleAvailabilityService,
    private readonly serviceNumbers: ScheduledServiceNumberService,
  ) {}

  async assertFleetOwnership(
    organizationId: string,
    clientId: string,
    vehicleId: string,
    driverId: string | null,
  ) {
    const vehicle = await this.prisma.vehicle.findFirst({
      where: {
        id: vehicleId,
        organizationId,
        clientId,
        deletedAt: null,
      },
      select: { id: true, plate: true, isActive: true },
    });
    if (!vehicle || !vehicle.isActive) {
      throw new BadRequestException(
        'El vehículo no pertenece a la flota activa del cliente.',
      );
    }
    if (!driverId) return { vehicle, driver: null };
    const driver = await this.prisma.drivers.findFirst({
      where: { id: driverId, organizationId, clientId, deletedAt: null },
      select: { id: true, name: true, isActive: true },
    });
    if (!driver || !driver.isActive) {
      throw new BadRequestException(
        'El conductor no pertenece a la flota activa del cliente.',
      );
    }
    return { vehicle, driver };
  }

  async scheduleForRequest(
    input: ClientDeliveryForRequestInput,
  ): Promise<ClientDeliveryScheduled> {
    const { vehicle, driver } = await this.prepare(input, {
      excludeRequestId: input.externalRequestId,
    });
    const row = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.scheduledService.findUnique({
        where: { externalRequestId: input.externalRequestId },
        select: { id: true, status: true },
      });
      if (existing) {
        if (LOCKED_STATUSES.includes(existing.status)) {
          throw new ConflictException(
            'La entrega ya está en curso o finalizada; no se puede reprogramar.',
          );
        }
        await tx.scheduledService.update({
          where: { id: existing.id },
          data: {
            vehicleId: vehicle.id,
            clientId: input.clientId,
            driverId: driver.id,
            driverName: driver.name,
            serviceDate: parseServiceDate(input.serviceDate),
            pickupTime: input.pickupTime,
            label: input.label,
            isClientDelivery: true,
            status: 'PROGRAMADO',
            confirmedAt: null,
          },
        });
        await this.replaceWastes(tx, existing.id, input);
        return tx.scheduledService.findUniqueOrThrow({
          where: { id: existing.id },
          select: { id: true, serviceNumber: true },
        });
      }
      return this.createService(tx, input, vehicle.id, driver, {
        externalRequestId: input.externalRequestId,
      });
    });
    return this.toResult(row, vehicle, driver, input);
  }

  async scheduleAdditional(
    input: AdditionalClientDeliveryInput,
  ): Promise<ClientDeliveryScheduled> {
    const { vehicle, driver } = await this.prepare(input, {});
    const row = await this.prisma.$transaction((tx) =>
      this.createService(tx, input, vehicle.id, driver, {
        referenceWasteRequestId: input.referenceWasteRequestId,
      }),
    );
    return this.toResult(row, vehicle, driver, input);
  }

  async findClientDeliveryService(
    organizationId: string,
    clientId: string,
    serviceId: string,
  ): Promise<ClientDeliveryServiceSnapshot | null> {
    const row = await this.prisma.scheduledService.findFirst({
      where: {
        id: serviceId,
        organizationId,
        clientId,
        isClientDelivery: true,
      },
      select: {
        id: true,
        status: true,
        vehicleId: true,
        driverId: true,
        driverName: true,
        serviceDate: true,
        pickupTime: true,
        externalRequestId: true,
        referenceWasteRequestId: true,
        wasteTypes: {
          select: {
            wasteTypeId: true,
            declaredQuantity: true,
            measurementUnitId: true,
          },
        },
      },
    });
    if (!row) return null;
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id: row.vehicleId },
      select: { plate: true },
    });
    return {
      id: row.id,
      status: row.status,
      changeable:
        !LOCKED_STATUSES.includes(row.status) && row.status !== 'CANCELADO',
      vehicleId: row.vehicleId,
      vehiclePlate: vehicle?.plate ?? null,
      driverId: row.driverId,
      driverName: row.driverName,
      serviceDate: row.serviceDate.toISOString().slice(0, 10),
      pickupTime: row.pickupTime,
      externalRequestId: row.externalRequestId,
      referenceWasteRequestId: row.referenceWasteRequestId,
      wastes: row.wasteTypes.map((waste) => ({
        wasteTypeId: waste.wasteTypeId,
        quantity:
          waste.declaredQuantity === null
            ? null
            : Number(waste.declaredQuantity),
        measurementUnitId: waste.measurementUnitId,
      })),
    };
  }

  async rescheduleService(
    input: ClientDeliveryInput & { serviceId: string },
  ): Promise<ClientDeliveryScheduled> {
    const current = await this.prisma.scheduledService.findFirst({
      where: {
        id: input.serviceId,
        organizationId: input.organizationId,
        clientId: input.clientId,
        isClientDelivery: true,
      },
      select: { id: true, status: true, externalRequestId: true },
    });
    if (!current) {
      throw new BadRequestException('El servicio de entrega no existe.');
    }
    if (
      LOCKED_STATUSES.includes(current.status) ||
      current.status === 'CANCELADO'
    ) {
      throw new ConflictException('El servicio ya no se puede cambiar.');
    }
    const { vehicle, driver } = await this.assertFleetOwnership(
      input.organizationId,
      input.clientId,
      input.vehicleId,
      input.driverId,
    );
    if (!driver) {
      throw new BadRequestException('Selecciona el conductor de la entrega.');
    }
    const conflict = await this.availability.findTimeConflict(
      input.organizationId,
      vehicle.id,
      input.serviceDate,
      input.pickupTime,
      current.externalRequestId ?? undefined,
    );
    if (conflict) {
      throw new ConflictException(
        scheduledServiceTimeConflictMessage(
          conflict.label,
          conflict.pickupTime,
        ),
      );
    }
    const row = await this.prisma.scheduledService.update({
      where: { id: current.id },
      data: {
        vehicleId: vehicle.id,
        driverId: driver.id,
        driverName: driver.name,
        serviceDate: parseServiceDate(input.serviceDate),
        pickupTime: input.pickupTime,
        status: 'PROGRAMADO',
        confirmedAt: null,
      },
      select: { id: true, serviceNumber: true },
    });
    return this.toResult(row, vehicle, driver, input);
  }

  async cancelForRequest(externalRequestId: string): Promise<void> {
    const existing = await this.prisma.scheduledService.findUnique({
      where: { externalRequestId },
      select: { id: true, status: true },
    });
    if (!existing) return;
    if (LOCKED_STATUSES.includes(existing.status)) {
      throw new ConflictException(
        'La entrega ya está en curso o finalizada; no se puede cancelar.',
      );
    }
    await this.prisma.scheduledService.update({
      where: { id: existing.id },
      data: { status: 'CANCELADO' },
    });
  }

  private async prepare(
    input: ClientDeliveryInput,
    exclude: { excludeRequestId?: string },
  ) {
    const { vehicle, driver } = await this.assertFleetOwnership(
      input.organizationId,
      input.clientId,
      input.vehicleId,
      input.driverId,
    );
    if (!driver) {
      throw new BadRequestException('Selecciona el conductor de la entrega.');
    }
    const conflict = await this.availability.findTimeConflict(
      input.organizationId,
      vehicle.id,
      input.serviceDate,
      input.pickupTime,
      exclude.excludeRequestId,
    );
    if (conflict) {
      throw new ConflictException(
        scheduledServiceTimeConflictMessage(
          conflict.label,
          conflict.pickupTime,
        ),
      );
    }
    return { vehicle, driver };
  }

  private async createService(
    tx: Prisma.TransactionClient,
    input: ClientDeliveryInput,
    vehicleId: string,
    driver: { id: string; name: string },
    link: { externalRequestId?: string; referenceWasteRequestId?: string },
  ) {
    const serviceNumber = await this.serviceNumbers.next(
      tx,
      input.organizationId,
    );
    return tx.scheduledService.create({
      data: {
        organizationId: input.organizationId,
        sourceType: 'AD_HOC',
        status: 'PROGRAMADO',
        priority: 'MEDIA',
        vehicleId,
        clientId: input.clientId,
        driverId: driver.id,
        driverName: driver.name,
        serviceDate: parseServiceDate(input.serviceDate),
        pickupTime: input.pickupTime,
        label: input.label,
        serviceNumber,
        isClientDelivery: true,
        externalRequestId: link.externalRequestId ?? null,
        referenceWasteRequestId: link.referenceWasteRequestId ?? null,
        wasteTypes: {
          create: this.dedupe(input.wastes).map((waste) => ({
            organizationId: input.organizationId,
            wasteTypeId: waste.wasteTypeId,
            declaredQuantity: waste.quantity,
            measurementUnitId: waste.measurementUnitId,
          })),
        },
      },
      select: { id: true, serviceNumber: true },
    });
  }

  private async replaceWastes(
    tx: Prisma.TransactionClient,
    serviceId: string,
    input: ClientDeliveryInput,
  ) {
    await tx.scheduledServiceWasteType.deleteMany({
      where: { scheduledServiceId: serviceId },
    });
    const wastes = this.dedupe(input.wastes);
    if (wastes.length === 0) return;
    await tx.scheduledServiceWasteType.createMany({
      data: wastes.map((waste) => ({
        organizationId: input.organizationId,
        scheduledServiceId: serviceId,
        wasteTypeId: waste.wasteTypeId,
        declaredQuantity: waste.quantity,
        measurementUnitId: waste.measurementUnitId,
      })),
    });
  }

  private dedupe(wastes: ClientDeliveryWasteInput[]) {
    const byType = new Map<string, ClientDeliveryWasteInput>();
    for (const waste of wastes) {
      const current = byType.get(waste.wasteTypeId);
      if (!current) {
        byType.set(waste.wasteTypeId, { ...waste });
        continue;
      }
      if (
        current.quantity !== null &&
        waste.quantity !== null &&
        current.measurementUnitId === waste.measurementUnitId
      ) {
        current.quantity += waste.quantity;
      }
    }
    return [...byType.values()];
  }

  private toResult(
    row: { id: string; serviceNumber: string | null },
    vehicle: { id: string; plate: string },
    driver: { id: string; name: string },
    input: ClientDeliveryInput,
  ): ClientDeliveryScheduled {
    return {
      id: row.id,
      serviceNumber: row.serviceNumber,
      vehicleId: vehicle.id,
      vehiclePlate: vehicle.plate,
      driverId: driver.id,
      driverName: driver.name,
      serviceDate: input.serviceDate,
      pickupTime: input.pickupTime,
    };
  }
}
