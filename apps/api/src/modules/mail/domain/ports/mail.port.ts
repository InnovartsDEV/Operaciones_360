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
}
