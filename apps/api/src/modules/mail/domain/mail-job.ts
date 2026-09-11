import type {
  AssignmentNoticeDetails,
  QuotationReadyDetails,
  UpcomingServiceReminderDetails,
  UrgentServiceCrewAlertDetails,
  WasteRequestCarteraRetainedAlertDetails,
  WasteRequestClientAcceptanceAlertDetails,
  WasteRequestClientRejectionAlertDetails,
  WasteRequestClientValidationAlertDetails,
  WasteRequestPendingSiesaValidationAlertDetails,
} from './ports/mail.port';

export type MailJob =
  | { type: 'sendVerificationEmail'; to: string; url: string }
  | { type: 'sendResetPassword'; to: string; url: string }
  | { type: 'sendInvitationEmail'; to: string; url: string }
  | {
      type: 'sendWasteRequestClientValidationAlert';
      to: string[];
      details: WasteRequestClientValidationAlertDetails;
    }
  | {
      type: 'sendWasteRequestCarteraRetainedAlert';
      to: string[];
      details: WasteRequestCarteraRetainedAlertDetails;
    }
  | {
      type: 'sendWasteRequestPendingSiesaValidationAlert';
      to: string[];
      details: WasteRequestPendingSiesaValidationAlertDetails;
    }
  | { type: 'sendClientPortalInvitation'; to: string; url: string }
  | {
      type: 'sendUpcomingServiceReminder';
      to: string;
      details: UpcomingServiceReminderDetails;
    }
  | {
      type: 'sendQuotationReadyEmail';
      to: string;
      details: QuotationReadyDetails;
    }
  | {
      type: 'sendWasteRequestClientRejectionAlert';
      to: string[];
      details: WasteRequestClientRejectionAlertDetails;
    }
  | {
      type: 'sendWasteRequestClientAcceptanceAlert';
      to: string[];
      details: WasteRequestClientAcceptanceAlertDetails;
    }
  | {
      type: 'sendUrgentServiceCrewAlert';
      to: string;
      details: UrgentServiceCrewAlertDetails;
    }
  | {
      type: 'sendAssignmentNotice';
      to: string;
      details: AssignmentNoticeDetails;
    };

export const MAIL_QUEUE = 'mail';
