export const MAIL_PORT = Symbol('MAIL_PORT');

export type WasteRequestClientValidationAlertDetails = {
  folio: string;
  requesterName: string;
  requesterDocumentNumber: string;
  organizationName: string;
};

export type WasteRequestCarteraRetainedAlertDetails = {
  folio: string;
  requesterName: string;
  requesterDocumentNumber: string;
  organizationName: string;
};

export type WasteRequestPendingSiesaValidationAlertDetails = {
  folio: string;
  requesterName: string;
  requesterDocumentNumber: string;
  organizationName: string;
};

export type UpcomingServiceReminderDetails = {
  serviceNumber: string | null;
  serviceDate: string;
  pickupTime: string | null;
  label: string | null;
};

export type QuotationReadyDocumentLink = {
  label: string;
  url: string;
};

export type QuotationReadyCreditStudy = {
  status: 'APROBADO' | 'RECHAZADO';
  creditLimit: number | null;
  reason: string | null;
};

export type QuotationReadyDetails = {
  folio: string;
  organizationName: string;
  portalUrl: string;
  documents: QuotationReadyDocumentLink[];
  creditStudy?: QuotationReadyCreditStudy | null;
};

export type WasteRequestClientRejectionAlertDetails = {
  folio: string;
  requesterName: string;
  organizationName: string;
  reason: string;
};

export type WasteRequestClientAcceptanceAlertDetails = {
  folio: string;
  requesterName: string;
  organizationName: string;
};

export type UrgentServiceCrewAlertDetails = {
  serviceNumber: string | null;
  serviceDate: string;
  pickupTime: string | null;
  label: string | null;
  clientName: string | null;
  priority: 'ALTA' | 'URGENTE';
};

export type AssignmentNoticeKind = 'SERVICIO' | 'RUTA_FIJA' | 'VEHICULO';
export type AssignmentNoticeChange =
  | 'ASIGNACION'
  | 'REASIGNACION'
  | 'DESASIGNACION';

export type AssignmentNoticeDetails = {
  kind: AssignmentNoticeKind;
  change: AssignmentNoticeChange;
  recipientName: string;
  recipientRole: string | null;
  reference: string | null;
  vehiclePlate: string | null;
  previousVehiclePlate: string | null;
  driverName: string | null;
  serviceDate: string | null;
  pickupTime: string | null;
  clientName: string | null;
  weekdays: string[] | null;
  crew: { name: string; role: string | null }[];
  reason: string | null;
};

export interface MailPort {
  sendVerificationEmail(to: string, url: string): Promise<void>;
  sendResetPassword(to: string, url: string): Promise<void>;
  sendInvitationEmail(to: string, url: string): Promise<void>;
  sendWasteRequestClientValidationAlert(
    to: string[],
    details: WasteRequestClientValidationAlertDetails,
  ): Promise<void>;
  sendWasteRequestCarteraRetainedAlert(
    to: string[],
    details: WasteRequestCarteraRetainedAlertDetails,
  ): Promise<void>;
  sendWasteRequestPendingSiesaValidationAlert(
    to: string[],
    details: WasteRequestPendingSiesaValidationAlertDetails,
  ): Promise<void>;
  sendClientPortalInvitation(to: string, url: string): Promise<void>;
  sendUpcomingServiceReminder(
    to: string,
    details: UpcomingServiceReminderDetails,
  ): Promise<void>;
  sendQuotationReadyEmail(
    to: string,
    details: QuotationReadyDetails,
  ): Promise<void>;
  sendWasteRequestClientRejectionAlert(
    to: string[],
    details: WasteRequestClientRejectionAlertDetails,
  ): Promise<void>;
  sendWasteRequestClientAcceptanceAlert(
    to: string[],
    details: WasteRequestClientAcceptanceAlertDetails,
  ): Promise<void>;
  sendUrgentServiceCrewAlert(
    to: string,
    details: UrgentServiceCrewAlertDetails,
  ): Promise<void>;
  sendAssignmentNotice(
    to: string,
    details: AssignmentNoticeDetails,
  ): Promise<void>;
}
