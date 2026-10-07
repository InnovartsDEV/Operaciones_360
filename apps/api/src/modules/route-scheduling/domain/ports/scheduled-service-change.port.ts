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
  durationMinutes: number | null;
}

export interface ScheduledServiceChangePort {
  onServiceUpdated(change: ScheduledServiceChange): Promise<void>;
}
