import { vehicleLabel } from '@repo/shared';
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
import { nextRequestSequence } from '../../fixed-routes/infrastructure/persistence/request-sequence';
import { atVehiclePosition } from '../../../../common/http/vehicle-position-error';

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

export type ClientDeliveryVehicleInput = Pick<
  ClientDeliveryInput,
  'vehicleId' | 'driverId' | 'serviceDate' | 'pickupTime' | 'wastes'
>;

export type ClientDeliveryBatchInput = {
  organizationId: string;
  clientId: string;
  label: string | null;
  vehicles: ClientDeliveryVehicleInput[];
};

export type ClientDeliveryForRequestInput = ClientDeliveryBatchInput & {
  externalRequestId: string;
};

export type AdditionalClientDeliveryInput = ClientDeliveryBatchInput & {
  referenceWasteRequestId: string;
};

type DeliveryLink = {
  externalRequestId?: string;
  referenceWasteRequestId?: string;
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
    const found = await this.prisma.vehicle.findFirst({
      where: {
        id: vehicleId,
        organizationId,
        clientId,
        deletedAt: null,
      },
      select: { id: true, plate: true, internalCode: true, isActive: true },
    });
    if (!found || !found.isActive) {
      throw new BadRequestException(
        'El vehículo no pertenece a la flota activa del cliente.',
      );
    }
    const vehicle = {
      id: found.id,
      plate: vehicleLabel(found),
      isActive: found.isActive,
    };
    if (!driverId) return { vehicle, driver: null };
    const driver = await this.prisma.driver.findFirst({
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

  scheduleForRequest(
    input: ClientDeliveryForRequestInput,
  ): Promise<ClientDeliveryScheduled[]> {
    return this.scheduleBatch(input, {
      externalRequestId: input.externalRequestId,
    });
  }

  scheduleAdditional(
    input: AdditionalClientDeliveryInput,
  ): Promise<ClientDeliveryScheduled[]> {
    return this.scheduleBatch(input, {
      referenceWasteRequestId: input.referenceWasteRequestId,
    });
  }

  private async scheduleBatch(
    input: ClientDeliveryBatchInput,
    link: DeliveryLink,
  ): Promise<ClientDeliveryScheduled[]> {
    const total = input.vehicles.length;
    const prepared: {
      delivery: ClientDeliveryInput;
      vehicle: { id: string; plate: string };
      driver: { id: string; name: string };
    }[] = [];
    const slots = new Set<string>();
    for (const [index, vehicleInput] of input.vehicles.entries()) {
      const slot = `${vehicleInput.vehicleId}|${vehicleInput.serviceDate}|${vehicleInput.pickupTime}`;
      if (slots.has(slot)) {
        await atVehiclePosition(index, total, () =>
          Promise.reject(
            new ConflictException(
              'Este vehículo ya está en otra fila a la misma fecha y hora.',
            ),
          ),
        );
      }
      slots.add(slot);
      const delivery: ClientDeliveryInput = {
        organizationId: input.organizationId,
        clientId: input.clientId,
        label: input.label,
        ...vehicleInput,
      };
      const { vehicle, driver } = await atVehiclePosition(index, total, () =>
        this.prepare(delivery),
      );
      prepared.push({ delivery, vehicle, driver });
    }
    const rows = await this.prisma.$transaction(async (tx) => {
      const created: { id: string; serviceNumber: string | null }[] = [];
      for (const item of prepared) {
        created.push(
          await this.createService(
            tx,
            item.delivery,
            item.vehicle.id,
            item.driver,
            link,
          ),
        );
      }
      return created;
    });
    return rows.map((row, index) =>
      this.toResult(
        row,
        prepared[index].vehicle,
        prepared[index].driver,
        prepared[index].delivery,
      ),
    );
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
      select: { plate: true, internalCode: true },
    });
    return {
      id: row.id,
      status: row.status,
      changeable:
        !LOCKED_STATUSES.includes(row.status) && row.status !== 'CANCELADO',
      vehicleId: row.vehicleId,
      vehiclePlate: vehicle ? vehicleLabel(vehicle) : null,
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
      select: { id: true, status: true },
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
      current.id,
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

  private async prepare(input: ClientDeliveryInput) {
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
    link: DeliveryLink,
  ) {
    const serviceNumber = await this.serviceNumbers.next(
      tx,
      input.organizationId,
    );
    const requestSequence = await nextRequestSequence(
      tx,
      link.externalRequestId,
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
        requestSequence,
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
