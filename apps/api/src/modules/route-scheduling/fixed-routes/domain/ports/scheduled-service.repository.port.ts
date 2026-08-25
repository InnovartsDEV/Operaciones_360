import type { ScheduledService } from '../entities/scheduled-service.entity';

export const SCHEDULED_SERVICE_REPOSITORY = Symbol(
  'SCHEDULED_SERVICE_REPOSITORY',
);

export interface ScheduledServiceToUpsert {
  organizationId: string;
  fixedRouteId: string;
  fixedRouteStopId: string;
  vehicleId: string;
  clientId: string;
  serviceDate: Date;
}

export interface ScheduledServiceRepositoryPort {
  findByDate(organizationId: string, date: Date): Promise<ScheduledService[]>;
  findByVehicleAndDate(
    organizationId: string,
    vehicleId: string,
    date: Date,
  ): Promise<ScheduledService[]>;
  upsert(data: ScheduledServiceToUpsert): Promise<ScheduledService>;
  deleteByStopAndDate(fixedRouteStopId: string, date: Date): Promise<void>;
}
