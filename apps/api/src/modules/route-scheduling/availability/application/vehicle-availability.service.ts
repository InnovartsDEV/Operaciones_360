import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { VehicleAvailability, VehicleTimeConflict } from '@repo/shared';
import { VehiclesService } from '../../vehicles/application/vehicles.service';
import type { Vehicle } from '../../vehicles/domain/entities/vehicle.entity';
import {
  VEHICLE_CAPACITY_PORT,
  type VehicleCapacityPort,
} from '../../domain/ports/vehicle-capacity.port';
import {
  EXCLUSIVE_DEMAND_PORT,
  type ExclusiveDemandPort,
} from '../../domain/ports/exclusive-demand.port';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../../fixed-routes/domain/entities/scheduled-service.entity';

export type CheckAvailabilityParams = {
  organizationId: string;
  vehicleId: string;
  date: string;
  estimatedNewLoad: number;
  excludeRequestId?: string;
  pickupTime?: string;
};

@Injectable()
export class VehicleAvailabilityService {
  constructor(
    private readonly vehiclesService: VehiclesService,
    @Inject(VEHICLE_CAPACITY_PORT)
    private readonly vehicleCapacity: VehicleCapacityPort,
    @Inject(EXCLUSIVE_DEMAND_PORT)
    private readonly exclusiveDemand: ExclusiveDemandPort,
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory: ClientDirectoryPort,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServiceRepository: ScheduledServiceRepositoryPort,
  ) {}

  private async findTimedServices(
    organizationId: string,
    vehicleId: string,
    date: Date,
    excludeRequestId?: string,
    excludeServiceId?: string,
  ): Promise<ScheduledService[]> {
    const services = await this.scheduledServiceRepository.findByVehicleAndDate(
      organizationId,
      vehicleId,
      date,
    );
    return services.filter(
      (s) =>
        (!excludeRequestId || s.externalRequestId !== excludeRequestId) &&
        (!excludeServiceId || s.id !== excludeServiceId),
    );
  }

  private findConflictAmong(
    services: ScheduledService[],
    pickupTime: string | undefined,
  ): VehicleTimeConflict | null {
    if (!pickupTime) return null;
    const conflict = services.find(
      (service) => service.pickupTime === pickupTime,
    );
    if (!conflict) return null;
    return {
      id: conflict.id,
      label: conflict.serviceNumber ?? conflict.label ?? 'sin número',
      pickupTime,
    };
  }

  async findTimeConflict(
    organizationId: string,
    vehicleId: string,
    date: string,
    pickupTime: string | undefined,
    excludeRequestId?: string,
    excludeServiceId?: string,
  ): Promise<VehicleTimeConflict | null> {
    if (!pickupTime) return null;
    const services = await this.findTimedServices(
      organizationId,
      vehicleId,
      new Date(date),
      excludeRequestId,
      excludeServiceId,
    );
    return this.findConflictAmong(services, pickupTime);
  }

  async checkAvailability(
    params: CheckAvailabilityParams,
  ): Promise<VehicleAvailability> {
    const {
      organizationId,
      vehicleId,
      date,
      estimatedNewLoad,
      excludeRequestId,
      pickupTime,
    } = params;

    let vehicle: Vehicle;
    try {
      vehicle = await this.vehiclesService.findOne(vehicleId, organizationId);
    } catch {
      throw new BadRequestException(
        'Vehículo no válido para esta organización.',
      );
    }

    const capacity = await this.vehicleCapacity.getMaxCapacity(vehicle);
    const maxCapacity = capacity === null ? null : capacity.value;
    const maxCapacityUnit = capacity === null ? null : capacity.unit;
    const serviceDate = new Date(date);

    const services = await this.scheduledServiceRepository.findByVehicleAndDate(
      organizationId,
      vehicleId,
      serviceDate,
    );

    const adHocServices = services.filter(
      (s) =>
        s.sourceType === 'AD_HOC' &&
        (!excludeRequestId || s.externalRequestId !== excludeRequestId),
    );
    const adHocExistingServices: VehicleAvailability['existingServices'] =
      await Promise.all(
        adHocServices.map(async (s) => ({
          id: s.id,
          label:
            s.label?.trim() ||
            (s.clientId
              ? await this.clientDirectory.findClientName(s.clientId)
              : null) ||
            s.serviceNumber ||
            'Servicio puntual sin nombre',
          estimatedLoad: s.estimatedLoad ?? 0,
          source: 'AD_HOC' as const,
          pickupTime: s.pickupTime,
        })),
      );

    const routeServices = services.filter(
      (s) => s.sourceType === 'FIXED_ROUTE',
    );
    const routeServicesWithLoad: VehicleAvailability['existingServices'] = [];
    for (const service of routeServices) {
      const [avg, clientName] = await Promise.all([
        this.exclusiveDemand.estimateClientDailyLoad(
          organizationId,
          service.clientId,
          excludeRequestId,
          capacity?.unitId ?? null,
        ),
        service.clientId
          ? this.clientDirectory.findClientName(service.clientId)
          : Promise.resolve(null),
      ]);
      routeServicesWithLoad.push({
        id: service.id,
        label: clientName ?? service.serviceNumber ?? 'Cliente de ruta fija',
        estimatedLoad: avg ?? 0,
        source: 'ROUTE',
        pickupTime: service.pickupTime,
      });
    }

    const existingServices = [
      ...adHocExistingServices,
      ...routeServicesWithLoad,
    ];
    const scheduledLoad = existingServices.reduce(
      (sum, s) => sum + s.estimatedLoad,
      0,
    );

    const remainingCapacity =
      maxCapacity === null ? null : maxCapacity - scheduledLoad;
    const hasCapacity =
      remainingCapacity === null || remainingCapacity >= estimatedNewLoad;

    const timeConflict = this.findConflictAmong(
      services.filter(
        (s) => !excludeRequestId || s.externalRequestId !== excludeRequestId,
      ),
      pickupTime,
    );

    return {
      timeConflict,
      vehicleId,
      date,
      maxCapacity,
      maxCapacityUnit,
      scheduledLoad,
      estimatedNewLoad,
      remainingCapacity,
      hasCapacity,
      existingServices,
    };
  }
}
