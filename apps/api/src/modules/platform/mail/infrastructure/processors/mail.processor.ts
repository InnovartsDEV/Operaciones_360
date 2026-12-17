import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PrismaService } from '../../../prisma/prisma.service';
import { MAIL_QUEUE, type MailJob } from '../../domain/mail-job';
import type { MailSendResult } from '../../domain/ports/mail.port';
import { NodemailerMailAdapter } from '../adapters/nodemailer-mail.adapter';
import { parseBranding } from '@repo/shared';
import {
  parseBrandLogo,
  runWithMailBrand,
  type MailBrand,
} from '../templates/mail-brand';

const PLATFORM_ACCOUNT_MAILS: ReadonlySet<MailJob['type']> = new Set([
  'sendVerificationEmail',
  'sendResetPassword',
]);

@Processor(MAIL_QUEUE, { concurrency: 5 })
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger('App - MailProcessor');

  constructor(
    private readonly mailer: NodemailerMailAdapter,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job<MailJob>): Promise<void> {
    const data = job.data;
    const to = Array.isArray(data.to) ? data.to.join(', ') : data.to;
    this.logger.log(
      `Processing job ${job.id} (${data.type}) attempt ${job.attemptsMade + 1}/${job.opts.attempts} to ${to || '(sin destinatarios)'}`,
    );

    const brand = await this.resolveBrand(data);
    const info = await runWithMailBrand(brand, () => this.deliver(data));
    await this.markSent(data, info);
  }

  private async resolveBrand(data: MailJob): Promise<MailBrand | null> {
    if (PLATFORM_ACCOUNT_MAILS.has(data.type)) return null;
    const organizationId = data.context?.organizationId;
    if (!organizationId) return null;
    try {
      const organization = await this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, logo: true, metadata: true },
      });
      if (!organization) return null;
      return {
        name: organization.name,
        logo: parseBrandLogo(
          organization.logo ?? parseBranding(organization.metadata).logoUrl,
        ),
      };
    } catch (error) {
      this.logger.warn(
        `No se pudo leer la marca de la organización ${organizationId}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private async deliver(data: MailJob): Promise<MailSendResult | void> {
    let info: MailSendResult | void;
    switch (data.type) {
      case 'sendVerificationEmail':
        info = await this.mailer.sendVerificationEmail(data.to, data.url);
        break;
      case 'sendResetPassword':
        info = await this.mailer.sendResetPassword(data.to, data.url);
        break;
      case 'sendInvitationEmail':
        info = await this.mailer.sendInvitationEmail(data.to, data.url);
        break;
      case 'sendWasteRequestClientValidationAlert':
        info = await this.mailer.sendWasteRequestClientValidationAlert(
          data.to,
          data.details,
        );
        break;
      case 'sendWasteRequestNewClientVerificationAlert':
        info = await this.mailer.sendWasteRequestNewClientVerificationAlert(
          data.to,
          data.details,
        );
        break;
      case 'sendWasteRequestCarteraRetainedAlert':
        info = await this.mailer.sendWasteRequestCarteraRetainedAlert(
          data.to,
          data.details,
        );
        break;
      case 'sendWasteRequestProgressNotice':
        info = await this.mailer.sendWasteRequestProgressNotice(
          data.to,
          data.details,
        );
        break;
      case 'sendWasteRequestPendingSiesaValidationAlert':
        info = await this.mailer.sendWasteRequestPendingSiesaValidationAlert(
          data.to,
          data.details,
        );
        break;
      case 'sendClientPortalInvitation':
        info = await this.mailer.sendClientPortalInvitation(data.to, data.url);
        break;
      case 'sendClientPortalAccessGranted':
        info = await this.mailer.sendClientPortalAccessGranted(
          data.to,
          data.url,
        );
        break;
      case 'sendClientPasswordReset':
        info = await this.mailer.sendClientPasswordReset(data.to, data.url);
        break;
      case 'sendDriverPortalInvitation':
        info = await this.mailer.sendDriverPortalInvitation(data.to, data.url);
        break;
      case 'sendUpcomingServiceReminder':
        info = await this.mailer.sendUpcomingServiceReminder(
          data.to,
          data.details,
        );
        break;
      case 'sendQuotationReadyEmail':
        info = await this.mailer.sendQuotationReadyEmail(data.to, data.details);
        break;
      case 'sendWasteRequestClientRejectionAlert':
        info = await this.mailer.sendWasteRequestClientRejectionAlert(
          data.to,
          data.details,
        );
        break;
      case 'sendWasteRequestClientAcceptanceAlert':
        info = await this.mailer.sendWasteRequestClientAcceptanceAlert(
          data.to,
          data.details,
        );
        break;
      case 'sendClientDeliveryScheduledAlert':
        info = await this.mailer.sendClientDeliveryScheduledAlert(
          data.to,
          data.details,
        );
        break;
      case 'sendDeliveryProposalStaffAlert':
        info = await this.mailer.sendDeliveryProposalStaffAlert(
          data.to,
          data.details,
        );
        break;
      case 'sendDeliveryProposalDecision':
        info = await this.mailer.sendDeliveryProposalDecision(
          data.to,
          data.details,
        );
        break;
      case 'sendUrgentServiceCrewAlert':
        info = await this.mailer.sendUrgentServiceCrewAlert(
          data.to,
          data.details,
        );
        break;
      case 'sendAssignmentNotice':
        info = await this.mailer.sendAssignmentNotice(data.to, data.details);
        break;
      case 'sendCollectionRecordedEmail':
        info = await this.mailer.sendCollectionRecordedEmail(
          data.to,
          data.details,
        );
        break;
      case 'sendWorkflowNotice':
        info = await this.mailer.sendWorkflowNotice(data.to, data.details);
        break;
    }
    return info;
  }

  private async markSent(data: MailJob, info: MailSendResult | void) {
    const emailLogId = data.context?.emailLogId;
    if (!emailLogId) return;
    const accepted = info?.accepted ?? [];
    const rejected = info?.rejected ?? [];
    try {
      await this.prisma.emailLog.update({
        where: { id: emailLogId },
        data: {
          status: 'SENT',
          messageId: info?.messageId ?? null,
          accepted,
          rejected,
          sentAt: new Date(),
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to update EmailLog ${emailLogId} as SENT: ${(error as Error).message}`,
        error,
      );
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
  onFailed(job: Job<MailJob> | undefined, error: Error) {
    this.logger.warn(
      `Job ${job?.id} (${job?.name}) failed attempt ${job?.attemptsMade}/${job?.opts.attempts}: ${error.message}`,
    );
    void this.markFailed(job, error);
  }

  private async markFailed(job: Job<MailJob> | undefined, error: Error) {
    const emailLogId = job?.data.context?.emailLogId;
    if (!emailLogId) return;
    const isLastAttempt = (job?.attemptsMade ?? 0) >= (job?.opts.attempts ?? 1);
    if (!isLastAttempt) return;
    try {
      await this.prisma.emailLog.update({
        where: { id: emailLogId },
        data: {
          status: 'FAILED',
          error: error.message,
          attempts: job?.attemptsMade ?? 0,
        },
      });
    } catch (updateError) {
      this.logger.error(
        `Failed to update EmailLog ${emailLogId} as FAILED: ${(updateError as Error).message}`,
        updateError,
      );
    }
  }

  @OnWorkerEvent('error')
  onError(error: Error) {
    this.logger.error(
      `Worker error (probable falla de conexión a Redis): ${error.message}`,
      error,
    );
  }
}
