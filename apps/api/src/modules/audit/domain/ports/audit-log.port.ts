import type { AuditLog } from '../entities/audit-log.entity';

export const AUDIT_LOG_PORT = Symbol('AUDIT_LOG_PORT');

export type NewAuditLogEntry = Omit<AuditLog, 'id' | 'createdAt'>;

export type AuditLogQuery = {
  organizationId: string;
  entityType?: string;
  limit: number;
  offset: number;
};

export type AuditLogPage = {
  items: AuditLog[];
  total: number;
};

export type AuditLogEntityTypeCount = {
  entityType: string;
  count: number;
};

export interface AuditLogPort {
  record(entry: NewAuditLogEntry): Promise<void>;
  findMany(query: AuditLogQuery): Promise<AuditLogPage>;
  findEntityTypes(organizationId: string): Promise<AuditLogEntityTypeCount[]>;
}
