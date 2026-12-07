import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import {
  AuditLogPage,
  AuditLogPort,
  AuditLogQuery,
  AuditLogEntityTypeCount,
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

    const actorIds = new Set(
      items.map((item) => item.actorUserId).filter((id): id is string => !!id),
    );
    const actors = actorIds.size
      ? await this.prisma.user.findMany({
          where: { id: { in: [...actorIds] } },
          select: { id: true, name: true, email: true },
        })
      : [];
    const actorsById = new Map(actors.map((u) => [u.id, u]));

    return {
      items: items.map((item) => {
        const actor = item.actorUserId
          ? actorsById.get(item.actorUserId)
          : undefined;
        return {
          ...item,
          actorName: actor?.name ?? null,
          actorEmail: actor?.email ?? null,
          metadata: item.metadata as Record<string, unknown> | null,
        };
      }),
      total,
    };
  }

  async findEntityTypes(
    organizationId: string,
  ): Promise<AuditLogEntityTypeCount[]> {
    const grouped = await this.prisma.auditLog.groupBy({
      by: ['entityType'],
      where: { organizationId },
      _count: { _all: true },
      orderBy: { _count: { entityType: 'desc' } },
    });

    return grouped.map((group) => ({
      entityType: group.entityType,
      count: group._count._all,
    }));
  }
}
