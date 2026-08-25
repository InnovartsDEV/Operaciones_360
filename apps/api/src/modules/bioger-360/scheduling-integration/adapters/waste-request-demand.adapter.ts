import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type { ExclusiveDemandPort } from '../../../route-scheduling/domain/ports/exclusive-demand.port';

@Injectable()
export class WasteRequestDemandAdapter implements ExclusiveDemandPort {
  constructor(private readonly prisma: PrismaService) {}

  async estimateClientDailyLoad(
    organizationId: string,
    clientId: string | null,
    excludeRequestId?: string,
  ): Promise<number | null> {
    if (!clientId) return null;
    const result = await this.prisma.wasteRequestItem.aggregate({
      _avg: { approximateQuantity: true },
      where: {
        ...(excludeRequestId
          ? { wasteRequestId: { not: excludeRequestId } }
          : {}),
        wasteRequest: { organizationId, clientId },
      },
    });
    const avg = result._avg.approximateQuantity;
    return avg === null ? null : Number(avg);
  }
}
