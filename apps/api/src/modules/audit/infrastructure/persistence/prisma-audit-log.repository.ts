import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  AuditLogPage,
  AuditLogPort,
  AuditLogQuery,
  NewAuditLogEntry,
} from '../../domain/ports/audit-log.port';

@Injectable()
export class PrismaAuditLogRepository implements AuditLogPort {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: NewAuditLogEntry): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        organizationId: entry.organizationId,
        actorUserId: entry.actorUserId,
        requestId: entry.requestId,
        ipAddress: entry.ipAddress,
        userAgent: entry.userAgent,
        metadata: entry.metadata as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async findMany(query: AuditLogQuery): Promise<AuditLogPage> {
    const where: Prisma.AuditLogWhereInput = {
      organizationId: query.organizationId,
      ...(query.entityType ? { entityType: query.entityType } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: items.map((item) => ({
        ...item,
        metadata: item.metadata as Record<string, unknown> | null,
      })),
      total,
    };
  }
}
