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

export type QuotationReadyDetails = {
  folio: string;
  organizationName: string;
  portalUrl: string;
  documents: QuotationReadyDocumentLink[];
};

export type WasteRequestClientRejectionAlertDetails = {
  folio: string;
  requesterName: string;
  organizationName: string;
  reason: string;
};

export type UrgentServiceCrewAlertDetails = {
  serviceNumber: string | null;
  serviceDate: string;
  pickupTime: string | null;
  label: string | null;
  clientName: string | null;
  priority: 'ALTA' | 'URGENTE';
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
  sendUrgentServiceCrewAlert(
    to: string,
    details: UrgentServiceCrewAlertDetails,
  ): Promise<void>;
}
