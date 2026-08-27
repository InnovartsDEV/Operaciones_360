import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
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

  @Cron(CronExpression.EVERY_DAY_AT_7AM)
  async run(): Promise<void> {
    if (!this.notificationPort) return;

    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    tomorrow.setUTCHours(0, 0, 0, 0);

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
