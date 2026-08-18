import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { RouteExclusion } from '../../domain/entities/scheduled-service.entity';
import {
  RouteExclusionRepositoryPort,
  RouteExclusionToCreate,
} from '../../domain/ports/route-exclusion.repository.port';

@Injectable()
export class PrismaRouteExclusionRepository
  implements RouteExclusionRepositoryPort
{
  constructor(private readonly prisma: PrismaService) {}

  create(data: RouteExclusionToCreate): Promise<RouteExclusion> {
    return this.prisma.routeExclusion.create({
      data: {
        organizationId: data.organizationId,
        fixedRouteStopId: data.fixedRouteStopId,
        date: data.date,
        reason: data.reason ?? null,
      },
    });
  }

  async existsForStopAndDate(
    fixedRouteStopId: string,
    date: Date,
  ): Promise<boolean> {
    const count = await this.prisma.routeExclusion.count({
      where: { fixedRouteStopId, date },
    });
    return count > 0;
  }

  async findExcludedStopIds(date: Date): Promise<string[]> {
    const rows = await this.prisma.routeExclusion.findMany({
      where: { date },
      select: { fixedRouteStopId: true },
    });
    return rows.map((row) => row.fixedRouteStopId);
  }
}
