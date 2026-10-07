import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type {
  ScheduledServiceChange,
  ScheduledServiceChangePort,
} from '../../../route-scheduling/domain/ports/scheduled-service-change.port';

@Injectable()
export class WasteRequestScheduleSyncAdapter implements ScheduledServiceChangePort {
  constructor(private readonly prisma: PrismaService) {}

  async onServiceUpdated(change: ScheduledServiceChange): Promise<void> {
    await this.prisma.wasteRequest.updateMany({
      where: {
        organizationId: change.organizationId,
        scheduledServiceId: change.serviceId,
      },
      data: {
        scheduledVehicleId: change.vehicleId,
        scheduledDriverName: change.driverName,
        scheduledPickupDate: change.serviceDate,
        scheduledPickupTime: change.pickupTime,
        scheduledDurationMinutes: change.durationMinutes,
      },
    });
  }
}
