import { Inject, Injectable } from '@nestjs/common';
import { MAIL_PORT, type MailPort } from '../../../mail/domain/ports/mail.port';
import type {
  SchedulingNotificationPort,
  UpcomingServiceNotification,
  UrgentServiceCrewNotification,
} from '../../../route-scheduling/domain/ports/scheduling-notification.port';

@Injectable()
export class MailSchedulingNotificationAdapter implements SchedulingNotificationPort {
  constructor(@Inject(MAIL_PORT) private readonly mailPort: MailPort) {}

  async notifyUpcomingService(
    to: string,
    details: UpcomingServiceNotification,
  ): Promise<void> {
    await this.mailPort.sendUpcomingServiceReminder(to, {
      serviceNumber: details.serviceNumber,
      serviceDate: details.serviceDate.toISOString().slice(0, 10),
      pickupTime: details.pickupTime,
      label: details.label,
    });
  }

  async notifyUrgentServiceToCrew(
    to: string,
    details: UrgentServiceCrewNotification,
  ): Promise<void> {
    await this.mailPort.sendUrgentServiceCrewAlert(to, {
      serviceNumber: details.serviceNumber,
      serviceDate: details.serviceDate.toISOString().slice(0, 10),
      pickupTime: details.pickupTime,
      label: details.label,
      clientName: details.clientName,
      priority: details.priority,
    });
  }
}
