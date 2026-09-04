import type {
  ScheduledService,
  ScheduledServicePriority,
  ScheduledServiceStatus,
} from '../entities/scheduled-service.entity';
import type { CrewMemberInput } from './fixed-route.repository.port';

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

export interface AdHocScheduledServiceToUpsert {
  organizationId: string;
  vehicleId: string;
  clientId: string | null;
  serviceDate: Date;
  pickupTime: string;
  durationMinutes: number;
  driverId: string | null;
  driverName: string | null;
  label: string | null;
  estimatedLoad: number;
  notificationEmail: string | null;
  externalRequestId: string;
  priority: ScheduledServicePriority;
  crew: CrewMemberInput[];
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
  upsertAdHoc(data: AdHocScheduledServiceToUpsert): Promise<ScheduledService>;
  deleteByExternalRequestId(externalRequestId: string): Promise<void>;
  findByExternalRequestId(
    externalRequestId: string,
  ): Promise<ScheduledService | null>;
  findById(id: string): Promise<ScheduledService | null>;
  deleteById(id: string): Promise<void>;
  findAllByDateWithNotificationPending(date: Date): Promise<ScheduledService[]>;
  markNotificationSent(id: string): Promise<void>;
  updateStatus(
    id: string,
    status: ScheduledServiceStatus,
  ): Promise<ScheduledService>;
  updatePriority(
    id: string,
    priority: ScheduledServicePriority,
  ): Promise<ScheduledService>;
  reassignVehicle(
    organizationId: string,
    fromVehicleId: string,
    toVehicleId: string,
    date: Date,
  ): Promise<ScheduledService[]>;
}
