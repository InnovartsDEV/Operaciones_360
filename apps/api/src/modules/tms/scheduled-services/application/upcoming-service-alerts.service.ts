import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { getBogotaDateParts } from '../../../../common/date/bogota-date';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
import {
  SCHEDULING_NOTIFICATION_PORT,
  type SchedulingNotificationPort,
} from '../../domain/ports/scheduling-notification.port';

@Injectable()
export class UpcomingServiceAlertsService {
  private readonly logger = new Logger(UpcomingServiceAlertsService.name);

  constructor(
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServiceRepository: ScheduledServiceRepositoryPort,
    @Optional()
    @Inject(SCHEDULING_NOTIFICATION_PORT)
    private readonly notificationPort?: SchedulingNotificationPort,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_7AM, { timeZone: 'America/Bogota' })
  async run(): Promise<void> {
    if (!this.notificationPort) return;

    const { year, month, day } = getBogotaDateParts(new Date());
    const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));

    const services =
      await this.scheduledServiceRepository.findAllByDateWithNotificationPending(
        tomorrow,
      );

    for (const service of services) {
      if (!service.notificationEmail) continue;
      try {
        await this.notificationPort.notifyUpcomingService(
          service.notificationEmail,
          {
            organizationId: service.organizationId,
            serviceNumber: service.serviceNumber,
            serviceDate: service.serviceDate,
            pickupTime: service.pickupTime,
            label: service.label,
          },
        );
        await this.scheduledServiceRepository.markNotificationSent(service.id);
      } catch (error) {
        this.logger.error(
          `Failed to send upcoming-service reminder for ${service.id}`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }
  }
}
