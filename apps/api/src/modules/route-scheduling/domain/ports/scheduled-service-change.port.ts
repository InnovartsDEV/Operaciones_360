export const SCHEDULED_SERVICE_CHANGE_PORT = Symbol(
  'SCHEDULED_SERVICE_CHANGE_PORT',
);

export interface ScheduledServiceChange {
  serviceId: string;
  organizationId: string;
  vehicleId: string;
  driverName: string | null;
  serviceDate: Date;
  pickupTime: string | null;
}

export interface ScheduledServiceCancellation {
  serviceId: string;
  organizationId: string;
  externalRequestId: string;
}

export interface ScheduledServiceChangePort {
  onServiceUpdated(change: ScheduledServiceChange): Promise<void>;
  onServiceCancelled(cancellation: ScheduledServiceCancellation): Promise<void>;
}
