import {
  SCHEDULED_SERVICE_ALREADY_EXCLUDED_MESSAGE,
  SCHEDULED_SERVICE_EXCLUDE_HAS_COLLECTION_MESSAGE,
  SCHEDULED_SERVICE_HAS_RESULT_MESSAGE,
  SCHEDULED_SERVICE_LOCKED_MESSAGE,
  SCHEDULED_SERVICE_STALE_MESSAGE,
} from '@repo/shared';
import type {
  RouteExclusion,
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
  wasteTypeIds: string[];
  clientDelivery?: {
    pickupTime: string | null;
    referenceWasteRequestId: string | null;
    wastes: {
      wasteTypeId: string;
      declaredQuantity: number | null;
      measurementUnitId: string | null;
    }[];
  };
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
  manifestNumber: string | null;
  receivedByName?: string | null;
  receivedByDocument?: string | null;
  photos: { storagePath: string; mimeType: string }[];
  signature?: { storagePath: string; mimeType: string } | null;
  discharges: {
    wasteTypeId: string;
    quantity: number;
    measurementUnitId: string;
  }[];
}

export interface RegisterClientArrivalInput {
  organizationId: string;
  serviceIds: string[];
  userId: string;
  manifestNumber: string | null;
  at: Date;
}

export interface DriverServiceScope {
  organizationId: string;
  driverId: string;
  fixedRouteIds: string[];
  vehicleIds: string[];
}

export interface AdHocScheduledServiceToCreate {
  organizationId: string;
  vehicleId: string;
  clientId: string | null;
  serviceDate: Date;
  pickupTime: string;
  driverId: string | null;
  driverName: string | null;
  label: string | null;
  estimatedLoad: number;
  notificationEmail: string | null;
  externalRequestId: string | null;
  priority: ScheduledServicePriority;
  crew: CrewMemberInput[];
  wasteTypeIds: string[];
}

export interface ScheduledServiceUpdateData {
  vehicleId?: string;
  clientId?: string | null;
  serviceDate?: Date;
  pickupTime?: string | null;
  driverId?: string | null;
  driverName?: string | null;
  label?: string | null;
  estimatedLoad?: number | null;
  notificationEmail?: string | null;
  crew?: CrewMemberInput[];
  wasteTypeIds?: string[];
}

export interface FixedRouteReschedule {
  organizationId: string;
  fixedRouteStopId: string;
  fromDate: Date;
  toDate: Date;
  reason: string;
}

export interface ExcludeStopOnDateInput {
  organizationId: string;
  fixedRouteStopId: string;
  date: Date;
  reason?: string | null;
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
    super(SCHEDULED_SERVICE_LOCKED_MESSAGE);
  }
}

export class ScheduledServiceStaleError extends Error {
  constructor() {
    super(SCHEDULED_SERVICE_STALE_MESSAGE);
  }
}

export class ScheduledServiceHasResultError extends Error {
  constructor() {
    super(SCHEDULED_SERVICE_HAS_RESULT_MESSAGE);
  }
}

export class FixedRouteRescheduleConflictError extends Error {
  constructor() {
    super('La ruta ya tiene programada esta parada en la fecha elegida.');
  }
}

export class FixedRouteStopOccupiedError extends Error {
  constructor(readonly serviceNumber: string | null) {
    super('Ya hay otro servicio de esta parada en la fecha elegida.');
  }
}

export class ScheduledServiceHasCollectionError extends Error {
  constructor() {
    super(SCHEDULED_SERVICE_EXCLUDE_HAS_COLLECTION_MESSAGE);
  }
}

export class RouteStopAlreadyExcludedError extends Error {
  constructor() {
    super(SCHEDULED_SERVICE_ALREADY_EXCLUDED_MESSAGE);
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
  findByVehicleForTrip(
    organizationId: string,
    vehicleId: string,
    date: Date,
  ): Promise<ScheduledService[]>;
  findClientDeliveriesDue(
    organizationId: string,
    vehicleId: string,
    upToDate: Date,
  ): Promise<ScheduledService[]>;
  registerClientArrival(input: RegisterClientArrivalInput): Promise<string[]>;
  upsert(data: ScheduledServiceToUpsert): Promise<ScheduledService | null>;
  excludeStopOnDate(input: ExcludeStopOnDateInput): Promise<RouteExclusion>;
  createAdHoc(data: AdHocScheduledServiceToCreate): Promise<ScheduledService>;
  deleteByExternalRequestId(externalRequestId: string): Promise<void>;
  findAllByExternalRequestId(
    externalRequestId: string,
  ): Promise<ScheduledService[]>;
  cancelRequestService(id: string): Promise<ScheduledService>;
  findById(id: string): Promise<ScheduledService | null>;
  findByIds(organizationId: string, ids: string[]): Promise<ScheduledService[]>;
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
  findForDriverAwaitingDisposal(
    scope: DriverServiceScope,
    before: Date,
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
    vehicleIds?: string[],
  ): Promise<ScheduledService | null>;
  completeWithResult(
    input: CompleteWithResultInput,
  ): Promise<ScheduledService | null>;
  hasDisposalTripEntry(id: string): Promise<boolean>;
  updatePriority(
    id: string,
    priority: ScheduledServicePriority,
  ): Promise<ScheduledService>;
  reassignService(
    organizationId: string,
    id: string,
    assignment: { vehicleId: string; driverId: string; driverName: string },
  ): Promise<ScheduledService | null>;
  updateService(
    id: string,
    data: ScheduledServiceUpdateData,
    reschedule?: FixedRouteReschedule,
  ): Promise<ScheduledService>;
}
