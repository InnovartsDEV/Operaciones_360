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
  type ExternalVehicleLoad,
} from '../../domain/ports/exclusive-demand.port';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';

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

  private findConflictAmong(
    loads: ExternalVehicleLoad[],
    pickupTime: string | undefined,
    durationMinutes: number | undefined,
  ): VehicleTimeConflict | null {
    if (!pickupTime || !durationMinutes) return null;
    const conflict = loads.find(
      (load) =>
        load.pickupTime !== null &&
        load.durationMinutes !== null &&
        timeWindowsOverlap(
          { pickupTime, durationMinutes },
          {
            pickupTime: load.pickupTime,
            durationMinutes: load.durationMinutes,
          },
        ),
    );
    if (!conflict) return null;
    return {
      id: conflict.id,
      label: conflict.label,
      pickupTime: conflict.pickupTime!,
      durationMinutes: conflict.durationMinutes!,
    };
  }

  /**
   * Finds another exclusive booking on the same vehicle/date whose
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
  ): Promise<VehicleTimeConflict | null> {
    if (!pickupTime || !durationMinutes) return null;
    const loads = await this.exclusiveDemand.findVehicleLoadsByDate(
      organizationId,
      vehicleId,
      new Date(date),
      excludeRequestId,
    );
    return this.findConflictAmong(loads, pickupTime, durationMinutes);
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

    const maxCapacity = await this.vehicleCapacity.getMaxCapacity(vehicle);
    const serviceDate = new Date(date);

    const exclusiveLoads = await this.exclusiveDemand.findVehicleLoadsByDate(
      organizationId,
      vehicleId,
      serviceDate,
      excludeRequestId,
    );
    const exclusiveServices: VehicleAvailability['existingServices'] =
      exclusiveLoads.map((load) => ({
        id: load.id,
        label: load.label,
        estimatedLoad: load.estimatedLoad,
        source: 'EXCLUSIVE',
      }));

    const routeServices =
      await this.scheduledServiceRepository.findByVehicleAndDate(
        organizationId,
        vehicleId,
        serviceDate,
      );
    const routeServicesWithLoad: VehicleAvailability['existingServices'] = [];
    for (const service of routeServices) {
      const [avg, clientName] = await Promise.all([
        this.exclusiveDemand.estimateClientDailyLoad(
          organizationId,
          service.clientId,
          excludeRequestId,
        ),
        this.clientDirectory.findClientName(service.clientId),
      ]);
      routeServicesWithLoad.push({
        id: service.id,
        label: clientName ?? service.clientId,
        estimatedLoad: avg ?? 0,
        source: 'ROUTE',
      });
    }

    const existingServices = [...exclusiveServices, ...routeServicesWithLoad];
    const scheduledLoad = existingServices.reduce(
      (sum, s) => sum + s.estimatedLoad,
      0,
    );

    const remainingCapacity =
      maxCapacity === null ? null : maxCapacity - scheduledLoad;
    const hasCapacity =
      remainingCapacity === null || remainingCapacity >= estimatedNewLoad;

    const timeConflict = this.findConflictAmong(
      exclusiveLoads,
      pickupTime,
      durationMinutes,
    );

    return {
      timeConflict,
      vehicleId,
      date,
      maxCapacity,
      scheduledLoad,
      estimatedNewLoad,
      remainingCapacity,
      hasCapacity,
      existingServices,
    };
  }
}
