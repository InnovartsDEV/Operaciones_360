import type {
  ScheduledService,
  ScheduledServicePriority,
  ScheduledServiceSource,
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
  driverId: string;
  serviceDate: Date;
}

export type CollectionCompletionStatus = Extract<
  ScheduledServiceStatus,
  'PENDIENTE_INGRESO' | 'EJECUTADO'
>;

export interface CompleteWithResultInput {
  id: string;
  organizationId: string;
  driverId: string;
  userId: string;
  status: CollectionCompletionStatus;
  completedAt: Date;
  manifestNumber: string;
  photos: { storagePath: string; mimeType: string }[];
  discharges: {
    wasteTypeId: string;
    quantity: number;
    measurementUnitId: string;
  }[];
}

export interface DriverServiceScope {
  organizationId: string;
  driverId: string;
  fixedRouteIds: string[];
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
  wasteTypeIds: string[];
}

export interface ScheduledServiceUpdateData {
  vehicleId?: string;
  clientId?: string | null;
  serviceDate?: Date;
  pickupTime?: string | null;
  durationMinutes?: number | null;
  driverId?: string | null;
  driverName?: string | null;
  label?: string | null;
  estimatedLoad?: number | null;
  notificationEmail?: string | null;
  crew?: CrewMemberInput[];
  wasteTypeIds?: string[];
}

export interface ScheduledServicePageFilter {
  startDate: string;
  endDate: string;
  date?: string;
  vehicleId?: string;
  driverId?: string;
  statuses?: ScheduledServiceStatus[];
  priorities?: ScheduledServicePriority[];
  source?: ScheduledServiceSource;
  search?: string;
  overdue?: boolean;
  limit: number;
  offset: number;
}

export interface ScheduledServicePage {
  items: ScheduledService[];
  total: number;
  previousVehicleId: string | null;
}

export interface ScheduleSummaryRow {
  vehicleId: string;
  date: string;
  count: number;
  load: number;
}

export class ScheduledServiceLockedError extends Error {
  constructor() {
    super(
      'El servicio ya tiene la recolección registrada y no se puede modificar ni eliminar.',
    );
  }
}

export interface ScheduledServiceRepositoryPort {
  findByDate(organizationId: string, date: Date): Promise<ScheduledService[]>;
  findPage(
    organizationId: string,
    filter: ScheduledServicePageFilter,
  ): Promise<ScheduledServicePage>;
  summarizeRange(
    organizationId: string,
    startDate: string,
    endDate: string,
  ): Promise<ScheduleSummaryRow[]>;
  findByVehicleAndDate(
    organizationId: string,
    vehicleId: string,
    date: Date,
  ): Promise<ScheduledService[]>;
  upsert(data: ScheduledServiceToUpsert): Promise<ScheduledService>;
  deleteByStopAndDate(fixedRouteStopId: string, date: Date): Promise<void>;
  hasCompletedForStopAndDate(
    fixedRouteStopId: string,
    date: Date,
  ): Promise<boolean>;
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
    completedAt?: Date | null,
  ): Promise<ScheduledService>;
  findForDriverOnDate(
    scope: DriverServiceScope,
    date: Date,
  ): Promise<ScheduledService[]>;
  findDriverUpcomingAdHoc(
    scope: DriverServiceScope,
    from: Date,
  ): Promise<ScheduledService[]>;
  findDriverHistory(
    scope: DriverServiceScope,
    before: Date,
    skip: number,
    take: number,
  ): Promise<{ items: ScheduledService[]; total: number }>;
  advanceStatus(
    id: string,
    from: ScheduledServiceStatus,
    to: ScheduledServiceStatus,
    at: Date,
    driverId?: string,
  ): Promise<ScheduledService | null>;
  completeWithResult(
    input: CompleteWithResultInput,
  ): Promise<ScheduledService | null>;
  hasDisposalTripEntry(id: string): Promise<boolean>;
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
  updateService(
    id: string,
    data: ScheduledServiceUpdateData,
  ): Promise<ScheduledService>;
}
