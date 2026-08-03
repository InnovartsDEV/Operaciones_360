import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AUDIT_LOG_PORT } from './domain/ports/audit-log.port';
import { PrismaAuditLogRepository } from './infrastructure/persistence/prisma-audit-log.repository';
import { AuditInterceptor } from './infrastructure/http/audit.interceptor';
import { AuditLogController } from './infrastructure/http/audit-log.controller';
import { AuditLogService } from './application/audit-log.service';

@Module({
  controllers: [AuditLogController],
  providers: [
    AuditLogService,
    { provide: AUDIT_LOG_PORT, useClass: PrismaAuditLogRepository },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
  exports: [AuditLogService],
})
export class AuditModule {}
