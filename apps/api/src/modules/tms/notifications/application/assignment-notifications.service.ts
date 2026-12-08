import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { AssignmentNotificationSummary } from '@repo/shared';
import {
  SCHEDULING_NOTIFICATION_PORT,
  type AssignmentNotification,
  type SchedulingNotificationPort,
} from '../../domain/ports/scheduling-notification.port';
import {
  dedupeRecipients,
  type AssignmentRecipient,
} from '../domain/recipients';

export type AssignmentNoticeInput = Omit<
  AssignmentNotification,
  'recipientName' | 'recipientRole'
>;

@Injectable()
export class AssignmentNotificationsService {
  private readonly logger = new Logger(AssignmentNotificationsService.name);

  constructor(
    @Optional()
    @Inject(SCHEDULING_NOTIFICATION_PORT)
    private readonly notificationPort?: SchedulingNotificationPort,
  ) {}

  async notify(
    recipients: AssignmentRecipient[],
    skipped: string[],
    details: AssignmentNoticeInput,
  ): Promise<AssignmentNotificationSummary> {
    const deduped = dedupeRecipients(recipients);

    if (!this.notificationPort || deduped.length === 0) {
      return {
        notified: 0,
        failed: 0,
        skipped,
        recipients: deduped.map((recipient) => ({
          name: recipient.name,
          email: recipient.email,
          kind: recipient.kind,
          role: recipient.role,
          sent: false,
        })),
      };
    }

    const port = this.notificationPort;
    const results = await Promise.allSettled(
      deduped.map((recipient) =>
        port.notifyAssignment(recipient.email, {
          ...details,
          recipientName: recipient.name,
          recipientRole: recipient.role,
        }),
      ),
    );

    let notified = 0;
    let failed = 0;
    const summaryRecipients = deduped.map((recipient, index) => {
      const result = results[index];
      const sent = result.status === 'fulfilled';
      if (sent) {
        notified += 1;
      } else {
        failed += 1;
        this.logger.error(
          `Failed to send assignment notice to ${recipient.email}`,
          result.reason instanceof Error ? result.reason.stack : undefined,
        );
      }
      return {
        name: recipient.name,
        email: recipient.email,
        kind: recipient.kind,
        role: recipient.role,
        sent,
      };
    });

    return { notified, failed, skipped, recipients: summaryRecipients };
  }
}
