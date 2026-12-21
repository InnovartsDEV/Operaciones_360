import type { AssignmentNoticeDetails } from '../../domain/ports/mail.port';
import type { MailJobPayload } from '../../domain/mail-job';
import type { WasteRequestProgressNotice } from '@repo/shared';

const ASSIGNMENT_CHANGE_LABELS: Record<
  AssignmentNoticeDetails['change'],
  string
> = {
  ASIGNACION: 'Nueva asignación',
  REASIGNACION: 'Reasignación',
  MODIFICACION: 'Modificación',
  DESASIGNACION: 'Desasignación',
};

const ASSIGNMENT_KIND_LABELS: Record<AssignmentNoticeDetails['kind'], string> =
  {
    SERVICIO: 'servicio',
    RUTA_FIJA: 'ruta fija',
    VEHICULO: 'vehículo',
  };

const PROGRESS_NOTICE_SUBJECT: Record<WasteRequestProgressNotice, string> = {
  CLOSE_SUGGESTED: 'Solicitud lista para cerrar',
  OVERAGE: 'Solicitud con excedente',
  SHORTFALL: 'Solicitud con faltante sin vehículos',
  ALL_WEIGHED: 'Solicitud con todos los vehículos pesados',
};

const DRIVER_PROGRESS_NOTICE_SUBJECT: Record<
  WasteRequestProgressNotice,
  string
> = {
  ...PROGRESS_NOTICE_SUBJECT,
  SHORTFALL: 'Solicitud con faltante sin servicios pendientes',
  ALL_WEIGHED: 'Solicitud con todos los servicios completados',
};

export function getMailSubject(job: MailJobPayload): string {
  switch (job.type) {
    case 'sendVerificationEmail':
      return 'Verifica tu correo';
    case 'sendResetPassword':
      return 'Restablece tu contraseña';
    case 'sendInvitationEmail':
      return 'Invitación a organización';
    case 'sendWasteRequestClientValidationAlert':
      return `Cliente nuevo pendiente de validación — ${job.details.folio}`;
    case 'sendWasteRequestNewClientVerificationAlert':
      return `Cliente nuevo por verificar — ${job.details.folio}`;
    case 'sendWasteRequestCarteraRetainedAlert':
      return `Solicitud retenida por cartera — ${job.details.folio}`;
    case 'sendWasteRequestProgressNotice':
      return `${
        job.details.measuredBy === 'DRIVER'
          ? DRIVER_PROGRESS_NOTICE_SUBJECT[job.details.notice]
          : PROGRESS_NOTICE_SUBJECT[job.details.notice]
      } — ${job.details.folio}`;
    case 'sendWasteRequestPendingSiesaValidationAlert':
      return `Solicitud pendiente de validación de cartera — ${job.details.folio}`;
    case 'sendClientPortalInvitation':
      return 'Tu solicitud fue cotizada';
    case 'sendClientPortalAccessGranted':
      return 'Acceso a tu portal de cliente';
    case 'sendClientPasswordReset':
      return 'Restablece tu contraseña del portal';
    case 'sendDriverPortalInvitation':
      return 'Acceso a la app de conductores';
    case 'sendUpcomingServiceReminder': {
      const reference =
        job.details.serviceNumber ?? job.details.label ?? 'programado';
      return `Servicio próximo — ${reference}`;
    }
    case 'sendQuotationReadyEmail':
      return `Cotización lista — ${job.details.folio}`;
    case 'sendWasteRequestClientRejectionAlert':
      return `Cliente rechazó la cotización — ${job.details.folio}`;
    case 'sendWasteRequestClientAcceptanceAlert':
      return `Cliente aceptó la cotización — ${job.details.folio}`;
    case 'sendClientDeliveryScheduledAlert':
      return `Entrega del cliente programada — ${job.details.clientName}`;
    case 'sendDeliveryProposalStaffAlert': {
      const titles: Record<typeof job.details.event, string> = {
        NUEVA: 'Programación por aprobar',
        REEMPLAZO: 'Cambio de programación por aprobar',
        CANCELADA: 'Programación cancelada por el cliente',
        RUTA_PAUSADA: 'Entregas recurrentes pausadas',
        RUTA_REANUDADA: 'Entregas recurrentes reanudadas',
        RUTA_TERMINADA: 'Entregas recurrentes terminadas',
      };
      return `${titles[job.details.event]} — ${job.details.clientName}`;
    }
    case 'sendDeliveryProposalDecision':
      return job.details.decision === 'APROBADA'
        ? `Tu entrega fue aprobada — ${job.details.proposalFolio}`
        : `Tu entrega no fue aprobada — ${job.details.proposalFolio}`;
    case 'sendUrgentServiceCrewAlert': {
      const priorityLabel =
        job.details.priority === 'URGENTE' ? 'Urgente' : 'Alta prioridad';
      const reference =
        job.details.serviceNumber ?? job.details.label ?? 'sin folio';
      return `${priorityLabel} — servicio ${reference}`;
    }
    case 'sendCollectionRecordedEmail':
      return `${job.details.wasteEnabled !== false ? 'Recolección realizada' : 'Servicio realizado'} – Servicio ${job.details.serviceNumber ?? job.details.folio ?? 'programado'}`;
    case 'sendAssignmentNotice':
      return `${ASSIGNMENT_CHANGE_LABELS[job.details.change]} — ${ASSIGNMENT_KIND_LABELS[job.details.kind]}`;
    case 'sendWorkflowNotice':
      return job.details.subject;
  }
}
