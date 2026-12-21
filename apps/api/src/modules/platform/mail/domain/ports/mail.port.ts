import type { WasteRequestProgressNotice } from '@repo/shared';

export const MAIL_PORT = Symbol('MAIL_PORT');

export type MailSendResult = {
  messageId: string | null;
  accepted: string[];
  rejected: string[];
};

export type MailJobContext = {
  organizationId?: string | null;
  clientId?: string | null;
};

export type WasteRequestClientValidationAlertDetails = {
  folio: string;
  requesterName: string;
  requesterDocumentNumber: string;
  organizationName: string;
};

export type WasteRequestNewClientVerificationAlertDetails =
  WasteRequestClientValidationAlertDetails & { requestsUrl: string };

export type WasteRequestCarteraRetainedAlertDetails = {
  folio: string;
  requesterName: string;
  requesterDocumentNumber: string;
  organizationName: string;
};

export type WasteRequestProgressNoticeDetails = {
  notice: WasteRequestProgressNotice;
  folio: string;
  clientName: string;
  organizationName: string;
  requestedKg: number | null;
  deliveredKg: number;
  shortfallKg: number | null;
  overageKg: number | null;
  tolerancePercent: number;
  requestUrl: string;
  measuredBy?: 'WEIGHING' | 'DRIVER';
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

export type CollectionRecordedDischargeDetails = {
  wasteTypeName: string;
  disposalCellName: string | null;
  quantity: number;
  unitName: string | null;
};

export type WorkflowNoticeDetails = {
  subject: string;
  body: string;
  html?: string;
};

export type CollectionRecordedDetails = {
  clientName: string | null;
  serviceNumber: string | null;
  folio: string | null;
  recordedAt: string;
  manifestNumber: string | null;
  documentLabel?: string | null;
  wasteEnabled: boolean;
  discharges: CollectionRecordedDischargeDetails[];
  portalUrl: string;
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

export type QuotationReadyBreakdownItem = {
  wasteTypeName: string;
  treatmentName: string | null;
  quantity: number;
  unitName: string;
  unitValue: number | null;
  lineValue: number | null;
};

export type QuotationReadyBreakdown = {
  items: QuotationReadyBreakdownItem[];
  disposalSubtotal: number | null;
  tripsCount: number | null;
  vehicleTariffValue: number | null;
  transportValue: number | null;
  total: number | null;
  quotedValue: number | null;
  vatRate?: number | null;
  vatValue?: number | null;
  totalWithVat?: number | null;
  adjustment?: number | null;
};

export type QuotationReadyDetails = {
  folio: string;
  organizationName: string;
  portalUrl: string;
  documents: QuotationReadyDocumentLink[];
  creditStudy?: QuotationReadyCreditStudy | null;
  breakdown?: QuotationReadyBreakdown | null;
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

export type ClientDeliveryScheduledAlertDetails = {
  clientName: string;
  referenceFolio: string;
  kind: 'ADICIONAL' | 'RECURRENTE';
  schedule: string;
  pickupTime: string;
  vehiclePlate: string;
  driverName: string;
  wastes: {
    wasteTypeName: string;
    quantity: number;
    unitName: string | null;
  }[];
  organizationName: string;
};

export type DeliveryProposalAlertWaste = {
  wasteTypeName: string;
  quantity: number | null;
  unitName: string | null;
};

export type DeliveryProposalStaffAlertDetails = {
  event:
    | 'NUEVA'
    | 'REEMPLAZO'
    | 'CANCELADA'
    | 'RUTA_PAUSADA'
    | 'RUTA_REANUDADA'
    | 'RUTA_TERMINADA';
  clientName: string;
  proposalFolio: string | null;
  referenceFolio: string;
  kindLabel: string;
  schedule: string;
  pickupTime: string | null;
  vehiclePlate: string | null;
  driverName: string | null;
  wastes: DeliveryProposalAlertWaste[];
  reason: string | null;
  reviewUrl: string | null;
  organizationName: string;
};

export type DeliveryProposalDecisionDetails = {
  decision: 'APROBADA' | 'RECHAZADA';
  adjusted: boolean;
  clientName: string | null;
  proposalFolio: string;
  referenceFolio: string;
  kindLabel: string;
  schedule: string;
  pickupTime: string | null;
  vehiclePlate: string | null;
  driverName: string | null;
  reason: string | null;
  portalUrl: string;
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
  | 'MODIFICACION'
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
  wasteTypeNames?: string[];
};

export interface MailPort {
  sendVerificationEmail(
    to: string,
    url: string,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendResetPassword(
    to: string,
    url: string,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendInvitationEmail(
    to: string,
    url: string,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendWasteRequestClientValidationAlert(
    to: string[],
    details: WasteRequestClientValidationAlertDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendWasteRequestNewClientVerificationAlert(
    to: string[],
    details: WasteRequestNewClientVerificationAlertDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendWasteRequestCarteraRetainedAlert(
    to: string[],
    details: WasteRequestCarteraRetainedAlertDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendWasteRequestProgressNotice(
    to: string[],
    details: WasteRequestProgressNoticeDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendWasteRequestPendingSiesaValidationAlert(
    to: string[],
    details: WasteRequestPendingSiesaValidationAlertDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendClientPortalInvitation(
    to: string,
    url: string,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendClientPortalAccessGranted(
    to: string,
    url: string,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendClientPasswordReset(
    to: string,
    url: string,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendDriverPortalInvitation(
    to: string,
    url: string,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendUpcomingServiceReminder(
    to: string,
    details: UpcomingServiceReminderDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendQuotationReadyEmail(
    to: string,
    details: QuotationReadyDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendWasteRequestClientRejectionAlert(
    to: string[],
    details: WasteRequestClientRejectionAlertDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendWasteRequestClientAcceptanceAlert(
    to: string[],
    details: WasteRequestClientAcceptanceAlertDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendClientDeliveryScheduledAlert(
    to: string[],
    details: ClientDeliveryScheduledAlertDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendUrgentServiceCrewAlert(
    to: string,
    details: UrgentServiceCrewAlertDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendDeliveryProposalStaffAlert(
    to: string[],
    details: DeliveryProposalStaffAlertDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendDeliveryProposalDecision(
    to: string,
    details: DeliveryProposalDecisionDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendAssignmentNotice(
    to: string,
    details: AssignmentNoticeDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendCollectionRecordedEmail(
    to: string,
    details: CollectionRecordedDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
  sendWorkflowNotice(
    to: string[],
    details: WorkflowNoticeDetails,
    context?: MailJobContext,
  ): Promise<void | MailSendResult>;
}
