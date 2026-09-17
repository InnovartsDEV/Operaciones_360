import { Module } from '@nestjs/common';
import { EMAIL_LOG_PORT } from './domain/ports/email-log.port';
import { PrismaEmailLogRepository } from './infrastructure/persistence/prisma-email-log.repository';
import { EmailLogController } from './infrastructure/http/email-log.controller';
import { EmailLogService } from './application/email-log.service';

@Module({
  controllers: [EmailLogController],
  providers: [
    EmailLogService,
    { provide: EMAIL_LOG_PORT, useClass: PrismaEmailLogRepository },
  ],
  exports: [EmailLogService],
})
export class NotificationsModule {}
