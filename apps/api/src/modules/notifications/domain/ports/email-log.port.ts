import type { EmailLog, EmailLogStatus } from '@repo/shared';

export const EMAIL_LOG_PORT = Symbol('EMAIL_LOG_PORT');

export type EmailLogQuery = {
  organizationId: string;
  clientId?: string;
  template?: string;
  status?: EmailLogStatus;
  dateFrom?: string;
  dateTo?: string;
  limit: number;
  offset: number;
};

export type EmailLogPage = {
  items: EmailLog[];
  total: number;
};

export interface EmailLogPort {
  findMany(query: EmailLogQuery): Promise<EmailLogPage>;
}
