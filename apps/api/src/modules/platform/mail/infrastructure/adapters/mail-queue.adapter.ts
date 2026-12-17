import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  MAIL_QUEUE,
  type MailJob,
  type MailJobPayload,
} from '../../domain/mail-job';
import type {
  AssignmentNoticeDetails,
  CollectionRecordedDetails,
  MailJobContext,
  MailPort,
  QuotationReadyDetails,
  ClientDeliveryScheduledAlertDetails,
  DeliveryProposalDecisionDetails,
  DeliveryProposalStaffAlertDetails,
  UpcomingServiceReminderDetails,
  UrgentServiceCrewAlertDetails,
  WasteRequestCarteraRetainedAlertDetails,
  WasteRequestProgressNoticeDetails,
  WasteRequestClientAcceptanceAlertDetails,
  WasteRequestClientRejectionAlertDetails,
  WasteRequestClientValidationAlertDetails,
  WasteRequestNewClientVerificationAlertDetails,
  WasteRequestPendingSiesaValidationAlertDetails,
  WorkflowNoticeDetails,
} from '../../domain/ports/mail.port';
import { getMailSubject } from '../templates/mail-subject';
import { currentOrganizationScope } from '../../../../../common/organization-scope/organization-scope.context';

const ACCOUNT_MAILS: ReadonlySet<MailJobPayload['type']> = new Set([
  'sendVerificationEmail',
  'sendResetPassword',
  'sendClientPasswordReset',
]);

@Injectable()
export class MailQueueAdapter implements MailPort {
  private readonly logger = new Logger('App - MailQueue');

  constructor(
    @InjectQueue(MAIL_QUEUE) private readonly mailQueue: Queue<MailJob>,
    private readonly prisma: PrismaService,
  ) {}

  private async enqueue(
    payload: MailJobPayload,
    context?: MailJobContext,
  ): Promise<void> {
    const to = Array.isArray(payload.to) ? payload.to.join(', ') : payload.to;
    context = {
      ...context,
      organizationId:
        context?.organizationId ??
        (ACCOUNT_MAILS.has(payload.type)
          ? null
          : (currentOrganizationScope()?.organizationId ?? null)),
    };
    let emailLogId: string | undefined;
    try {
      const emailLog = await this.prisma.emailLog.create({
        data: {
          organizationId: context?.organizationId ?? null,
          clientId: context?.clientId ?? null,
          to: Array.isArray(payload.to) ? payload.to : [payload.to],
          template: payload.type,
          subject: getMailSubject(payload),
          status: 'QUEUED',
        },
      });
      emailLogId = emailLog.id;
    } catch (error) {
      this.logger.error(
        `Failed to create EmailLog for job ${payload.type} to ${to || '(sin destinatarios)'}: ${(error as Error).message}`,
        error,
      );
    }

    const job: MailJob = {
      ...payload,
      context: { ...context, emailLogId },
    };

    try {
      const added = await this.mailQueue.add(job.type, job, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: 100,
      });
      this.logger.log(
        `Queued job ${added.id} (${job.type}) to ${to || '(sin destinatarios)'}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to queue job ${job.type} to ${to || '(sin destinatarios)'}: ${(error as Error).message}`,
        error,
      );
      throw error;
    }
  }

  sendVerificationEmail(to: string, url: string, context?: MailJobContext) {
    return this.enqueue({ type: 'sendVerificationEmail', to, url }, context);
  }

  sendResetPassword(to: string, url: string, context?: MailJobContext) {
    return this.enqueue({ type: 'sendResetPassword', to, url }, context);
  }

  sendInvitationEmail(to: string, url: string, context?: MailJobContext) {
    return this.enqueue({ type: 'sendInvitationEmail', to, url }, context);
  }

  sendWasteRequestClientValidationAlert(
    to: string[],
    details: WasteRequestClientValidationAlertDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendWasteRequestClientValidationAlert', to, details },
      context,
    );
  }

  sendWasteRequestNewClientVerificationAlert(
    to: string[],
    details: WasteRequestNewClientVerificationAlertDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendWasteRequestNewClientVerificationAlert', to, details },
      context,
    );
  }

  sendWasteRequestCarteraRetainedAlert(
    to: string[],
    details: WasteRequestCarteraRetainedAlertDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendWasteRequestCarteraRetainedAlert', to, details },
      context,
    );
  }

  sendWasteRequestProgressNotice(
    to: string[],
    details: WasteRequestProgressNoticeDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendWasteRequestProgressNotice', to, details },
      context,
    );
  }

  sendWasteRequestPendingSiesaValidationAlert(
    to: string[],
    details: WasteRequestPendingSiesaValidationAlertDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendWasteRequestPendingSiesaValidationAlert', to, details },
      context,
    );
  }

  sendClientPortalInvitation(
    to: string,
    url: string,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendClientPortalInvitation', to, url },
      context,
    );
  }

  sendClientPortalAccessGranted(
    to: string,
    url: string,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendClientPortalAccessGranted', to, url },
      context,
    );
  }

  sendClientPasswordReset(to: string, url: string, context?: MailJobContext) {
    return this.enqueue({ type: 'sendClientPasswordReset', to, url }, context);
  }

  sendDriverPortalInvitation(
    to: string,
    url: string,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendDriverPortalInvitation', to, url },
      context,
    );
  }

  sendUpcomingServiceReminder(
    to: string,
    details: UpcomingServiceReminderDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendUpcomingServiceReminder', to, details },
      context,
    );
  }

  sendQuotationReadyEmail(
    to: string,
    details: QuotationReadyDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendQuotationReadyEmail', to, details },
      context,
    );
  }

  sendWasteRequestClientRejectionAlert(
    to: string[],
    details: WasteRequestClientRejectionAlertDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendWasteRequestClientRejectionAlert', to, details },
      context,
    );
  }

  sendWasteRequestClientAcceptanceAlert(
    to: string[],
    details: WasteRequestClientAcceptanceAlertDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendWasteRequestClientAcceptanceAlert', to, details },
      context,
    );
  }

  sendClientDeliveryScheduledAlert(
    to: string[],
    details: ClientDeliveryScheduledAlertDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendClientDeliveryScheduledAlert', to, details },
      context,
    );
  }

  sendDeliveryProposalStaffAlert(
    to: string[],
    details: DeliveryProposalStaffAlertDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendDeliveryProposalStaffAlert', to, details },
      context,
    );
  }

  sendDeliveryProposalDecision(
    to: string,
    details: DeliveryProposalDecisionDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendDeliveryProposalDecision', to, details },
      context,
    );
  }

  sendUrgentServiceCrewAlert(
    to: string,
    details: UrgentServiceCrewAlertDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendUrgentServiceCrewAlert', to, details },
      context,
    );
  }

  sendAssignmentNotice(
    to: string,
    details: AssignmentNoticeDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue({ type: 'sendAssignmentNotice', to, details }, context);
  }

  sendCollectionRecordedEmail(
    to: string,
    details: CollectionRecordedDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue(
      { type: 'sendCollectionRecordedEmail', to, details },
      context,
    );
  }

  sendWorkflowNotice(
    to: string[],
    details: WorkflowNoticeDetails,
    context?: MailJobContext,
  ) {
    return this.enqueue({ type: 'sendWorkflowNotice', to, details }, context);
  }
}
