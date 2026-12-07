import { Injectable } from '@nestjs/common';
import { ORDER_STOPS_SELECT } from '../../../../lib/order-pickup';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import type {
  ExternalServiceLocation,
  ExternalServicePoint,
  ServiceLocationPort,
} from '../../../route-scheduling/domain/ports/service-location.port';

type StopPoint = {
  kind?: string;
  address: string | null;
  city?: string | null;
  lat: number | null;
  lng: number | null;
};

function deliveryPoint(stop: StopPoint | undefined): ExternalServicePoint | null {
  if (!stop) return null;
  const hasCoordinates = stop.lat !== null && stop.lng !== null;
  const address =
    [stop.address, stop.city].filter((part) => !!part).join(', ') || null;
  if (!address && !hasCoordinates) return null;
  return {
    lat: hasCoordinates ? stop.lat : null,
    lng: hasCoordinates ? stop.lng : null,
    address,
  };
}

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
        stops: ORDER_STOPS_SELECT,
      },
    });

    const result: Record<string, ExternalServiceLocation> = {};
    for (const wasteRequest of wasteRequests) {
      const stops = wasteRequest.stops as StopPoint[];
      const pickup = stops.find((stop) => stop.kind !== 'DELIVERY');
      const delivery = deliveryPoint(
        stops.find((stop) => stop.kind === 'DELIVERY'),
      );
      result[wasteRequest.id] = {
        lat: pickup?.lat ?? null,
        lng: pickup?.lng ?? null,
        address: pickup?.address ?? null,
        ...(delivery ? { delivery } : {}),
      };
    }

    return result;
  }
}
