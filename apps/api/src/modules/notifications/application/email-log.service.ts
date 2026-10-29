import { Inject, Injectable } from '@nestjs/common';
import type { ListEmailLogs } from '@repo/shared';
import {
  EMAIL_LOG_PORT,
  type EmailLogPort,
} from '../domain/ports/email-log.port';

const MAX_LIMIT = 500;
const DEFAULT_LIMIT = 50;

@Injectable()
export class EmailLogService {
  constructor(
    @Inject(EMAIL_LOG_PORT) private readonly emailLogPort: EmailLogPort,
  ) {}

  findAll(organizationId: string, dto: ListEmailLogs) {
    return this.emailLogPort.findMany({
      organizationId,
      clientId: dto.clientId,
      template: dto.template,
      status: dto.status,
      dateFrom: dto.dateFrom,
      dateTo: dto.dateTo,
      limit: Math.min(dto.limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: dto.offset ?? 0,
    });
  }
}
