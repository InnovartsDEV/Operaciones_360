import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import type {
  ScheduledServiceCancellation,
  ScheduledServiceChange,
  ScheduledServiceChangePort,
} from '../../../route-scheduling/domain/ports/scheduled-service-change.port';
import { WasteRequestsService } from '../../waste-requests/application/waste-requests.service';
import { requestIdsByService } from '../../waste-requests/infrastructure/persistence/request-ids-by-service';

@Injectable()
export class WasteRequestScheduleSyncAdapter implements ScheduledServiceChangePort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly moduleRef: ModuleRef,
  ) {}

  private async resync(
    organizationId: string,
    serviceId: string,
  ): Promise<void> {
    const requestId = (await requestIdsByService(this.prisma, [serviceId])).get(
      serviceId,
    );
    if (!requestId) return;
    const wasteRequests = this.moduleRef.get(WasteRequestsService, {
      strict: false,
    });
    await wasteRequests.syncAfterServiceChange(organizationId, requestId);
  }

  async onServiceUpdated(change: ScheduledServiceChange): Promise<void> {
    await this.resync(change.organizationId, change.serviceId);
  }

  async onServiceCancelled(
    cancellation: ScheduledServiceCancellation,
  ): Promise<void> {
    await this.resync(cancellation.organizationId, cancellation.serviceId);
  }
}
