export const SCHEDULING_NOTIFICATION_PORT = Symbol(
  'SCHEDULING_NOTIFICATION_PORT',
);

export interface UpcomingServiceNotification {
  serviceNumber: string | null;
  serviceDate: Date;
  pickupTime: string | null;
  label: string | null;
}

export interface SchedulingNotificationPort {
  notifyUpcomingService(
    to: string,
    details: UpcomingServiceNotification,
  ): Promise<void>;
}
