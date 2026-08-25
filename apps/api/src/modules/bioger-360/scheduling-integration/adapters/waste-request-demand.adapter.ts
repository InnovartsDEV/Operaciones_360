import { Injectable } from '@nestjs/common';
import type { ScheduledWasteRequestService } from '@repo/shared';
import type { WasteRequestStatus } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  ExclusiveDemandPort,
  ExternalVehicleLoad,
} from '../../../route-scheduling/domain/ports/exclusive-demand.port';

const OPEN_STATUS_FILTER: { notIn: WasteRequestStatus[] } = {
  notIn: ['RECHAZADA', 'CERRADA'],
};

@Injectable()
export class WasteRequestDemandAdapter implements ExclusiveDemandPort {
  constructor(private readonly prisma: PrismaService) {}

  async findCommitmentsByDate(
    organizationId: string,
    date: Date,
  ): Promise<ScheduledWasteRequestService[]> {
    const requests = await this.prisma.wasteRequest.findMany({
      where: {
        organizationId,
        scheduledVehicleId: { not: null },
        scheduledPickupDate: date,
        status: OPEN_STATUS_FILTER,
      },
    });
    return requests.map((wr) => ({
      id: wr.id,
      folio: wr.folio,
      vehicleId: wr.scheduledVehicleId!,
      requesterName: wr.requesterName,
      driverName: wr.scheduledDriverName,
      serviceDate: date.toISOString().slice(0, 10),
      pickupTime: wr.scheduledPickupTime,
      durationMinutes: wr.scheduledDurationMinutes,
    }));
  }

  async findVehicleLoadsByDate(
    organizationId: string,
    vehicleId: string,
    date: Date,
    excludeRequestId?: string,
  ): Promise<ExternalVehicleLoad[]> {
    const requests = await this.prisma.wasteRequest.findMany({
      where: {
        organizationId,
        scheduledVehicleId: vehicleId,
        scheduledPickupDate: date,
        ...(excludeRequestId ? { id: { not: excludeRequestId } } : {}),
        status: OPEN_STATUS_FILTER,
      },
      include: { items: true },
    });
    return requests.map((wr) => ({
      id: wr.id,
      label: wr.folio,
      estimatedLoad: wr.items.reduce(
        (sum, item) => sum + Number(item.approximateQuantity),
        0,
      ),
      pickupTime: wr.scheduledPickupTime,
      durationMinutes: wr.scheduledDurationMinutes,
    }));
  }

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
