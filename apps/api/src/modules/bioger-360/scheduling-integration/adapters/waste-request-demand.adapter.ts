import { Injectable } from '@nestjs/common';
import { convertQuantity } from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import type { ExclusiveDemandPort } from '../../../route-scheduling/domain/ports/exclusive-demand.port';

@Injectable()
export class WasteRequestDemandAdapter implements ExclusiveDemandPort {
  constructor(private readonly prisma: PrismaService) {}

  async estimateClientDailyLoad(
    organizationId: string,
    clientId: string | null,
    excludeRequestId?: string,
    targetUnitId?: string | null,
  ): Promise<number | null> {
    if (!clientId) return null;
    const groups = await this.prisma.orderLine.groupBy({
      by: ['measurementUnitId'],
      _sum: { approximateQuantity: true },
      _count: { _all: true },
      where: {
        ...(excludeRequestId
          ? { wasteRequestId: { not: excludeRequestId } }
          : {}),
        wasteRequest: { organizationId, clientId },
      },
    });
    const totalItems = groups.reduce((sum, g) => sum + g._count._all, 0);
    if (totalItems === 0) return null;

    const units = targetUnitId
      ? await this.prisma.parameter.findMany({
          where: {
            id: {
              in: [targetUnitId, ...groups.map((g) => g.measurementUnitId)],
            },
          },
          select: { id: true, attributes: true },
        })
      : [];
    const unitsById = new Map(
      units.map((unit) => [
        unit.id,
        {
          id: unit.id,
          attributes: unit.attributes as Record<string, unknown>,
        },
      ]),
    );
    const target = targetUnitId ? unitsById.get(targetUnitId) : undefined;

    const total = groups.reduce((sum, group) => {
      const quantity = Number(group._sum.approximateQuantity ?? 0);
      if (!target) return sum + quantity;
      const from = unitsById.get(group.measurementUnitId);
      try {
        return sum + convertQuantity(quantity, from, target);
      } catch {
        return sum + quantity;
      }
    }, 0);
    return total / totalItems;
  }
}
