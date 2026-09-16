import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { MAIL_QUEUE, type MailJob } from '../../domain/mail-job';
import type {
  AssignmentNoticeDetails,
  MailPort,
  QuotationReadyDetails,
  UpcomingServiceReminderDetails,
  UrgentServiceCrewAlertDetails,
  WasteRequestCarteraRetainedAlertDetails,
  WasteRequestClientAcceptanceAlertDetails,
  WasteRequestClientRejectionAlertDetails,
  WasteRequestClientValidationAlertDetails,
  WasteRequestPendingSiesaValidationAlertDetails,
} from '../../domain/ports/mail.port';

@Injectable()
export class MailQueueAdapter implements MailPort {
  private readonly logger = new Logger('App - MailQueue');

  constructor(
    @InjectQueue(MAIL_QUEUE) private readonly mailQueue: Queue<MailJob>,
  ) {}

  private enqueue(job: MailJob): Promise<void> {
    const to = Array.isArray(job.to) ? job.to.join(', ') : job.to;
    return this.mailQueue
      .add(job.type, job, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: 100,
      })
      .then((added) => {
        this.logger.log(
          `Queued job ${added.id} (${job.type}) to ${to || '(sin destinatarios)'}`,
        );
      })
      .catch((error) => {
        this.logger.error(
          `Failed to queue job ${job.type} to ${to || '(sin destinatarios)'}: ${error.message}`,
          error,
        );
        throw error;
      });
  }

  sendVerificationEmail(to: string, url: string) {
    return this.enqueue({ type: 'sendVerificationEmail', to, url });
  }

  sendResetPassword(to: string, url: string) {
    return this.enqueue({ type: 'sendResetPassword', to, url });
  }

  sendInvitationEmail(to: string, url: string) {
    return this.enqueue({ type: 'sendInvitationEmail', to, url });
  }

  sendWasteRequestClientValidationAlert(
    to: string[],
    details: WasteRequestClientValidationAlertDetails,
  ) {
    return this.enqueue({
      type: 'sendWasteRequestClientValidationAlert',
      to,
      details,
    });
  }

  sendWasteRequestCarteraRetainedAlert(
    to: string[],
    details: WasteRequestCarteraRetainedAlertDetails,
  ) {
    return this.enqueue({
      type: 'sendWasteRequestCarteraRetainedAlert',
      to,
      details,
    });
  }

  sendWasteRequestPendingSiesaValidationAlert(
    to: string[],
    details: WasteRequestPendingSiesaValidationAlertDetails,
  ) {
    return this.enqueue({
      type: 'sendWasteRequestPendingSiesaValidationAlert',
      to,
      details,
    });
  }

  sendClientPortalInvitation(to: string, url: string) {
    return this.enqueue({ type: 'sendClientPortalInvitation', to, url });
  }

  sendUpcomingServiceReminder(
    to: string,
    details: UpcomingServiceReminderDetails,
  ) {
    return this.enqueue({ type: 'sendUpcomingServiceReminder', to, details });
  }

  sendQuotationReadyEmail(to: string, details: QuotationReadyDetails) {
    return this.enqueue({ type: 'sendQuotationReadyEmail', to, details });
  }

  sendWasteRequestClientRejectionAlert(
    to: string[],
    details: WasteRequestClientRejectionAlertDetails,
  ) {
    return this.enqueue({
      type: 'sendWasteRequestClientRejectionAlert',
      to,
      details,
    });
  }

  sendWasteRequestClientAcceptanceAlert(
    to: string[],
    details: WasteRequestClientAcceptanceAlertDetails,
  ) {
    return this.enqueue({
      type: 'sendWasteRequestClientAcceptanceAlert',
      to,
      details,
    });
  }

  sendUrgentServiceCrewAlert(
    to: string,
    details: UrgentServiceCrewAlertDetails,
  ) {
    return this.enqueue({ type: 'sendUrgentServiceCrewAlert', to, details });
  }

  sendAssignmentNotice(to: string, details: AssignmentNoticeDetails) {
    return this.enqueue({ type: 'sendAssignmentNotice', to, details });
  }
}
