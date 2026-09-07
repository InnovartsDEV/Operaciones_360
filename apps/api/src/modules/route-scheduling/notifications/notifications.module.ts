import { Module } from '@nestjs/common';
import { AssignmentNotificationsService } from './application/assignment-notifications.service';

@Module({
  providers: [AssignmentNotificationsService],
  exports: [AssignmentNotificationsService],
})
export class NotificationsModule {}
