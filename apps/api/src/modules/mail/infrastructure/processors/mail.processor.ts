import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { MAIL_QUEUE, type MailJob } from '../../domain/mail-job';
import { NodemailerMailAdapter } from '../adapters/nodemailer-mail.adapter';

@Processor(MAIL_QUEUE, { concurrency: 5 })
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger('App - MailProcessor');

  constructor(private readonly mailer: NodemailerMailAdapter) {
    super();
  }

  async process(job: Job<MailJob>): Promise<void> {
    const data = job.data;
    const to = Array.isArray(data.to) ? data.to.join(', ') : data.to;
    this.logger.log(
      `Processing job ${job.id} (${data.type}) attempt ${job.attemptsMade + 1}/${job.opts.attempts} to ${to || '(sin destinatarios)'}`,
    );
    switch (data.type) {
      case 'sendVerificationEmail':
        return this.mailer.sendVerificationEmail(data.to, data.url);
      case 'sendResetPassword':
        return this.mailer.sendResetPassword(data.to, data.url);
      case 'sendInvitationEmail':
        return this.mailer.sendInvitationEmail(data.to, data.url);
      case 'sendWasteRequestClientValidationAlert':
        return this.mailer.sendWasteRequestClientValidationAlert(
          data.to,
          data.details,
        );
      case 'sendWasteRequestCarteraRetainedAlert':
        return this.mailer.sendWasteRequestCarteraRetainedAlert(
          data.to,
          data.details,
        );
      case 'sendWasteRequestPendingSiesaValidationAlert':
        return this.mailer.sendWasteRequestPendingSiesaValidationAlert(
          data.to,
          data.details,
        );
      case 'sendClientPortalInvitation':
        return this.mailer.sendClientPortalInvitation(data.to, data.url);
      case 'sendUpcomingServiceReminder':
        return this.mailer.sendUpcomingServiceReminder(data.to, data.details);
      case 'sendQuotationReadyEmail':
        return this.mailer.sendQuotationReadyEmail(data.to, data.details);
      case 'sendWasteRequestClientRejectionAlert':
        return this.mailer.sendWasteRequestClientRejectionAlert(
          data.to,
          data.details,
        );
      case 'sendWasteRequestClientAcceptanceAlert':
        return this.mailer.sendWasteRequestClientAcceptanceAlert(
          data.to,
          data.details,
        );
      case 'sendUrgentServiceCrewAlert':
        return this.mailer.sendUrgentServiceCrewAlert(data.to, data.details);
      case 'sendAssignmentNotice':
        return this.mailer.sendAssignmentNotice(data.to, data.details);
    }
  }

  @OnWorkerEvent('active')
  onActive(job: Job<MailJob>) {
    this.logger.log(`Job ${job.id} (${job.name}) started`);
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job<MailJob>) {
    this.logger.log(`Job ${job.id} (${job.name}) sent OK`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<MailJob>, error: Error) {
    this.logger.warn(
      `Job ${job.id} (${job.name}) failed attempt ${job.attemptsMade}/${job.opts.attempts}: ${error.message}`,
    );
  }

  @OnWorkerEvent('error')
  onError(error: Error) {
    this.logger.error(
      `Worker error (probable falla de conexión a Redis): ${error.message}`,
      error,
    );
  }
}
