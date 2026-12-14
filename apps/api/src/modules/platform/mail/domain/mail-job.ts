import type {
  AssignmentNoticeDetails,
  ClientDeliveryScheduledAlertDetails,
  DeliveryProposalDecisionDetails,
  DeliveryProposalStaffAlertDetails,
  CollectionRecordedDetails,
  MailJobContext,
  QuotationReadyDetails,
  UpcomingServiceReminderDetails,
  UrgentServiceCrewAlertDetails,
  WasteRequestCarteraRetainedAlertDetails,
  WasteRequestClientAcceptanceAlertDetails,
  WasteRequestClientRejectionAlertDetails,
  WasteRequestClientValidationAlertDetails,
  WasteRequestNewClientVerificationAlertDetails,
  WasteRequestPendingSiesaValidationAlertDetails,
  WasteRequestProgressNoticeDetails,
  WorkflowNoticeDetails,
} from './ports/mail.port';

export type { MailJobContext } from './ports/mail.port';

export type MailJobEmailLogContext = MailJobContext & { emailLogId?: string };

export type MailJob = MailJobPayload & { context?: MailJobEmailLogContext };

export type MailJobPayload =
  | { type: 'sendVerificationEmail'; to: string; url: string }
  | { type: 'sendResetPassword'; to: string; url: string }
  | { type: 'sendInvitationEmail'; to: string; url: string }
  | {
      type: 'sendWasteRequestClientValidationAlert';
      to: string[];
      details: WasteRequestClientValidationAlertDetails;
    }
  | {
      type: 'sendWasteRequestNewClientVerificationAlert';
      to: string[];
      details: WasteRequestNewClientVerificationAlertDetails;
    }
  | {
      type: 'sendWasteRequestCarteraRetainedAlert';
      to: string[];
      details: WasteRequestCarteraRetainedAlertDetails;
    }
  | {
      type: 'sendWasteRequestProgressNotice';
      to: string[];
      details: WasteRequestProgressNoticeDetails;
    }
  | {
      type: 'sendWasteRequestPendingSiesaValidationAlert';
      to: string[];
      details: WasteRequestPendingSiesaValidationAlertDetails;
    }
  | { type: 'sendClientPortalInvitation'; to: string; url: string }
  | { type: 'sendClientPortalAccessGranted'; to: string; url: string }
  | { type: 'sendClientPasswordReset'; to: string; url: string }
  | { type: 'sendDriverPortalInvitation'; to: string; url: string }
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
      type: 'sendClientDeliveryScheduledAlert';
      to: string[];
      details: ClientDeliveryScheduledAlertDetails;
    }
  | {
      type: 'sendDeliveryProposalStaffAlert';
      to: string[];
      details: DeliveryProposalStaffAlertDetails;
    }
  | {
      type: 'sendDeliveryProposalDecision';
      to: string;
      details: DeliveryProposalDecisionDetails;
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
    }
  | {
      type: 'sendCollectionRecordedEmail';
      to: string;
      details: CollectionRecordedDetails;
    }
  | {
      type: 'sendWorkflowNotice';
      to: string[];
      details: WorkflowNoticeDetails;
    };

export const MAIL_QUEUE = 'mail';
