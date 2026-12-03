import { Injectable } from '@nestjs/common';
import {
  ORDER_PICKUP_SELECT,
  orderPickupFields,
} from '../../../../lib/order-pickup';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  ExternalServiceLocation,
  ServiceLocationPort,
} from '../../../route-scheduling/domain/ports/service-location.port';

@Injectable()
export class WasteRequestServiceLocationAdapter implements ServiceLocationPort {
  constructor(private readonly prisma: PrismaService) {}

  async findServiceLocations(
    organizationId: string,
    externalIds: string[],
  ): Promise<Record<string, ExternalServiceLocation>> {
    if (externalIds.length === 0) return {};

    const wasteRequests = await this.prisma.order.findMany({
      where: { organizationId, id: { in: externalIds }, deletedAt: null },
      select: {
        id: true,
        stops: ORDER_PICKUP_SELECT,
      },
    });

    const result: Record<string, ExternalServiceLocation> = {};
    for (const wasteRequest of wasteRequests) {
      const pickup = orderPickupFields(wasteRequest.stops);
      result[wasteRequest.id] = {
        lat: pickup.pickupLat,
        lng: pickup.pickupLng,
        address: pickup.pickupAddress,
      };
    }

    return result;
  }
}
