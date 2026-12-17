import { Inject, Injectable } from '@nestjs/common';
import {
  MAIL_PORT,
  type MailPort,
} from '../../../platform/mail/domain/ports/mail.port';
import type {
  AssignmentNotification,
  SchedulingNotificationPort,
  UpcomingServiceNotification,
  UrgentServiceCrewNotification,
} from '../../../tms/domain/ports/scheduling-notification.port';

@Injectable()
export class MailSchedulingNotificationAdapter implements SchedulingNotificationPort {
  constructor(@Inject(MAIL_PORT) private readonly mailPort: MailPort) {}

  async notifyUpcomingService(
    to: string,
    details: UpcomingServiceNotification,
  ): Promise<void> {
    await this.mailPort.sendUpcomingServiceReminder(
      to,
      {
        serviceNumber: details.serviceNumber,
        serviceDate: details.serviceDate.toISOString().slice(0, 10),
        pickupTime: details.pickupTime,
        label: details.label,
      },
      { organizationId: details.organizationId },
    );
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

  async notifyDriverPortalInvitation(
    to: string,
    url: string,
    organizationId: string,
  ): Promise<void> {
    await this.mailPort.sendDriverPortalInvitation(to, url, { organizationId });
  }

  async notifyAssignment(
    to: string,
    details: AssignmentNotification,
  ): Promise<void> {
    await this.mailPort.sendAssignmentNotice(to, {
      kind: details.kind,
      change: details.change,
      recipientName: details.recipientName,
      recipientRole: details.recipientRole,
      reference: details.reference,
      vehiclePlate: details.vehiclePlate,
      previousVehiclePlate: details.previousVehiclePlate,
      driverName: details.driverName,
      serviceDate: details.serviceDate
        ? details.serviceDate.toISOString().slice(0, 10)
        : null,
      pickupTime: details.pickupTime,
      clientName: details.clientName,
      weekdays: details.weekdays,
      crew: details.crew,
      reason: details.reason,
      wasteTypeNames: details.wasteTypeNames ?? [],
    });
  }
}
