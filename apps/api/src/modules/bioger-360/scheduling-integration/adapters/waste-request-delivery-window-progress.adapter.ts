import { Injectable } from '@nestjs/common';
import type { DeliveryWindowProgress } from '@repo/shared';
import type { DeliveryWindowProgressPort } from '../../../route-scheduling/domain/ports/delivery-window-progress.port';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { totalRequestedKg } from '../../waste-requests/domain/waste-request-progress';

@Injectable()
export class WasteRequestDeliveryWindowProgressAdapter implements DeliveryWindowProgressPort {
  constructor(private readonly prisma: PrismaService) {}

  async findProgress(
    organizationId: string,
    externalRequestId: string,
  ): Promise<DeliveryWindowProgress | null> {
    const request = await this.prisma.order.findFirst({
      where: { id: externalRequestId, organizationId, deletedAt: null },
      select: {
        deliveredKg: true,
        items: { select: { requestedKg: true } },
      },
    });
    if (!request) return null;
    return {
      requestedKg: totalRequestedKg(
        request.items.map((item) => ({
          requestedKg:
            item.requestedKg === null ? null : Number(item.requestedKg),
        })),
      ),
      deliveredKg: Number(request.deliveredKg),
    };
  }
}
