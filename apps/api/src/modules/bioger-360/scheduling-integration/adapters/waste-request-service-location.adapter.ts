import { Injectable } from '@nestjs/common';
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

    const wasteRequests = await this.prisma.wasteRequest.findMany({
      where: { organizationId, id: { in: externalIds }, deletedAt: null },
      select: {
        id: true,
        pickupLat: true,
        pickupLng: true,
        pickupAddress: true,
      },
    });

    const result: Record<string, ExternalServiceLocation> = {};
    for (const wasteRequest of wasteRequests) {
      result[wasteRequest.id] = {
        lat: wasteRequest.pickupLat,
        lng: wasteRequest.pickupLng,
        address: wasteRequest.pickupAddress,
      };
    }

    return result;
  }
}
