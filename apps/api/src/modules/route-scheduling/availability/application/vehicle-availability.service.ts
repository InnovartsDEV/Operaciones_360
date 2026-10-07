import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import type { VehicleAvailability, VehicleTimeConflict } from '@repo/shared';
import { VehiclesService } from '../../vehicles/application/vehicles.service';
import type { Vehicle } from '../../vehicles/domain/entities/vehicle.entity';
import { timeWindowsOverlap } from '../../domain/time-window';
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
  durationMinutes?: number;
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

  private async findAdHocServices(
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
        s.sourceType === 'AD_HOC' &&
        (!excludeRequestId || s.externalRequestId !== excludeRequestId) &&
        (!excludeServiceId || s.id !== excludeServiceId),
    );
  }

  private findConflictAmong(
    services: ScheduledService[],
    pickupTime: string | undefined,
    durationMinutes: number | undefined,
  ): VehicleTimeConflict | null {
    if (!pickupTime || !durationMinutes) return null;
    const conflict = services.find(
      (s) =>
        s.pickupTime !== null &&
        s.durationMinutes !== null &&
        timeWindowsOverlap(
          { pickupTime, durationMinutes },
          { pickupTime: s.pickupTime, durationMinutes: s.durationMinutes },
        ),
    );
    if (!conflict) return null;
    return {
      id: conflict.id,
      label: conflict.label ?? conflict.id,
      pickupTime: conflict.pickupTime!,
      durationMinutes: conflict.durationMinutes!,
    };
  }

  /**
   * Finds another ad-hoc booking on the same vehicle/date whose
   * start-time + duration overlaps the given window. Returns null when no
   * pickupTime is given (legacy bookings without a time slot are never
   * checked) or when nothing overlaps. Used to block confirmScheduling.
   */
  async findTimeConflict(
    organizationId: string,
    vehicleId: string,
    date: string,
    pickupTime: string | undefined,
    durationMinutes: number | undefined,
    excludeRequestId?: string,
    excludeServiceId?: string,
  ): Promise<VehicleTimeConflict | null> {
    if (!pickupTime || !durationMinutes) return null;
    const services = await this.findAdHocServices(
      organizationId,
      vehicleId,
      new Date(date),
      excludeRequestId,
      excludeServiceId,
    );
    return this.findConflictAmong(services, pickupTime, durationMinutes);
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
      durationMinutes,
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
      adHocServices.map((s) => ({
        id: s.id,
        label: s.label ?? s.id,
        estimatedLoad: s.estimatedLoad ?? 0,
        source: 'AD_HOC',
      }));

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
        ),
        service.clientId
          ? this.clientDirectory.findClientName(service.clientId)
          : Promise.resolve(null),
      ]);
      routeServicesWithLoad.push({
        id: service.id,
        label: clientName ?? service.clientId ?? service.id,
        estimatedLoad: avg ?? 0,
        source: 'ROUTE',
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
      adHocServices,
      pickupTime,
      durationMinutes,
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
