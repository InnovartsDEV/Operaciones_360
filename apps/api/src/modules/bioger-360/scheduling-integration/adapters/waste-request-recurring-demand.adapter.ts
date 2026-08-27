import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  ClientRecurringReference,
  RecurringDemandPort,
} from '../../../route-scheduling/domain/ports/recurring-demand.port';

@Injectable()
export class WasteRequestRecurringDemandAdapter implements RecurringDemandPort {
  constructor(private readonly prisma: PrismaService) {}

  async findClientRecurringReference(
    organizationId: string,
    clientId: string,
  ): Promise<ClientRecurringReference | null> {
    const wasteRequest = await this.prisma.wasteRequest.findFirst({
      where: { organizationId, clientId, deletedAt: null },
      orderBy: { submittedAt: 'desc' },
      select: {
        pickupWeekdays: true,
        pickupStartDate: true,
        pickupFrequencyId: true,
        pickupAddress: true,
        pickupLat: true,
        pickupLng: true,
      },
    });

    if (!wasteRequest) return null;

    return {
      weekdays: wasteRequest.pickupWeekdays,
      startDate: wasteRequest.pickupStartDate
        ? wasteRequest.pickupStartDate.toISOString().slice(0, 10)
        : null,
      frequencyLabel: await this.resolveFrequencyLabel(
        wasteRequest.pickupFrequencyId,
      ),
      address: wasteRequest.pickupAddress,
      lat: wasteRequest.pickupLat,
      lng: wasteRequest.pickupLng,
    };
  }

  private async resolveFrequencyLabel(
    pickupFrequencyId: string | null,
  ): Promise<string | null> {
    if (!pickupFrequencyId) return null;
    const parameter = await this.prisma.parameter.findUnique({
      where: { id: pickupFrequencyId },
      select: { name: true },
    });
    return parameter?.name ?? null;
  }
}
