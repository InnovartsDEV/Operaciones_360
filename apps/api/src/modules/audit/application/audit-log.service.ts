import { Inject, Injectable } from '@nestjs/common';
import {
  AUDIT_LOG_PORT,
  type AuditLogPort,
  type NewAuditLogEntry,
} from '../domain/ports/audit-log.port';

const MAX_LIMIT = 500;
const DEFAULT_LIMIT = 50;

@Injectable()
export class AuditLogService {
  constructor(
    @Inject(AUDIT_LOG_PORT) private readonly auditLogPort: AuditLogPort,
  ) {}

  findAll(
    organizationId: string,
    entityType?: string,
    limit?: number,
    offset?: number,
  ) {
    return this.auditLogPort.findMany({
      organizationId,
      entityType,
      limit: Math.min(limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: offset ?? 0,
    });
  }

  findEntityTypes(organizationId: string) {
    return this.auditLogPort.findEntityTypes(organizationId);
  }

  record(entry: NewAuditLogEntry) {
    return this.auditLogPort.record(entry);
  }
}
