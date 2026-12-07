import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { RouteExclusion } from '../../domain/entities/scheduled-service.entity';
import {
  RouteExclusionRepositoryPort,
  RouteExclusionToCreate,
} from '../../domain/ports/route-exclusion.repository.port';

@Injectable()
export class PrismaRouteExclusionRepository implements RouteExclusionRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(data: RouteExclusionToCreate): Promise<RouteExclusion> {
    return this.prisma.routeException.create({
      data: {
        organizationId: data.organizationId,
        fixedRouteStopId: data.fixedRouteStopId,
        date: data.date,
        reason: data.reason ?? null,
      },
    });
  }

  async findExcludedStopIds(date: Date): Promise<string[]> {
    const rows = await this.prisma.routeException.findMany({
      where: { date },
      select: { fixedRouteStopId: true },
    });
    return rows.map((row) => row.fixedRouteStopId);
  }

  async findRescheduledOrigins(
    serviceIds: string[],
  ): Promise<Map<string, Date>> {
    if (serviceIds.length === 0) return new Map();
    const rows = await this.prisma.routeException.findMany({
      where: { rescheduledServiceId: { in: serviceIds } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { rescheduledServiceId: true, date: true },
    });
    const origins = new Map<string, Date>();
    for (const row of rows) {
      if (row.rescheduledServiceId && !origins.has(row.rescheduledServiceId)) {
        origins.set(row.rescheduledServiceId, row.date);
      }
    }
    return origins;
  }
}
