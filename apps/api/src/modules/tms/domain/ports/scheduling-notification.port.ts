export const SCHEDULING_NOTIFICATION_PORT = Symbol(
  'SCHEDULING_NOTIFICATION_PORT',
);

export interface UpcomingServiceNotification {
  organizationId: string;
  serviceNumber: string | null;
  serviceDate: Date;
  pickupTime: string | null;
  label: string | null;
}

export interface UrgentServiceCrewNotification {
  serviceNumber: string | null;
  serviceDate: Date;
  pickupTime: string | null;
  label: string | null;
  clientName: string | null;
  priority: 'ALTA' | 'URGENTE';
}

export type AssignmentNotificationKind = 'SERVICIO' | 'RUTA_FIJA' | 'VEHICULO';
export type AssignmentNotificationChange =
  | 'ASIGNACION'
  | 'REASIGNACION'
  | 'MODIFICACION'
  | 'DESASIGNACION';

export interface AssignmentNotification {
  kind: AssignmentNotificationKind;
  change: AssignmentNotificationChange;
  recipientName: string;
  recipientRole: string | null;
  reference: string | null;
  vehiclePlate: string | null;
  previousVehiclePlate: string | null;
  driverName: string | null;
  serviceDate: Date | null;
  pickupTime: string | null;
  clientName: string | null;
  weekdays: string[] | null;
  crew: { name: string; role: string | null }[];
  reason: string | null;
  wasteTypeNames?: string[];
}

export interface SchedulingNotificationPort {
  notifyUpcomingService(
    to: string,
    details: UpcomingServiceNotification,
  ): Promise<void>;
  notifyUrgentServiceToCrew(
    to: string,
    details: UrgentServiceCrewNotification,
  ): Promise<void>;
  notifyAssignment(to: string, details: AssignmentNotification): Promise<void>;
  notifyDriverPortalInvitation(
    to: string,
    url: string,
    organizationId: string,
  ): Promise<void>;
}
