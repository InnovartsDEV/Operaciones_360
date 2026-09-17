import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  EmailLogPage,
  EmailLogPort,
  EmailLogQuery,
} from '../../domain/ports/email-log.port';

@Injectable()
export class PrismaEmailLogRepository implements EmailLogPort {
  constructor(private readonly prisma: PrismaService) {}

  async findMany(query: EmailLogQuery): Promise<EmailLogPage> {
    const where: Prisma.EmailLogWhereInput = {
      organizationId: query.organizationId,
      ...(query.clientId ? { clientId: query.clientId } : {}),
      ...(query.template ? { template: query.template } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.dateFrom || query.dateTo
        ? {
            queuedAt: {
              ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
              ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.emailLog.findMany({
        where,
        include: { client: { select: { name: true } } },
        orderBy: { queuedAt: 'desc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.emailLog.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        id: item.id,
        organizationId: item.organizationId,
        clientId: item.clientId,
        clientName: item.client?.name ?? null,
        to: item.to,
        template: item.template,
        subject: item.subject,
        status: item.status,
        messageId: item.messageId,
        accepted: item.accepted,
        rejected: item.rejected,
        error: item.error,
        attempts: item.attempts,
        queuedAt: item.queuedAt,
        sentAt: item.sentAt,
        metadata: item.metadata as Record<string, unknown> | null,
      })),
      total,
    };
  }
}
