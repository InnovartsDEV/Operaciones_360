import { Injectable } from '@nestjs/common';
import type {
  ServiceCompletionPort,
  ServicesCompleted,
} from '../../../tms/domain/ports/service-completion.port';
import { WasteRequestProgressService } from '../../waste-requests/application/waste-request-progress.service';

@Injectable()
export class WasteRequestCompletionAdapter implements ServiceCompletionPort {
  constructor(private readonly progress: WasteRequestProgressService) {}

  async onServicesCompleted(completion: ServicesCompleted): Promise<void> {
    await this.progress.recomputeForServices({
      organizationId: completion.organizationId,
      serviceIds: completion.serviceIds,
      tripId: completion.tripId,
      ticketNumber: completion.ticketNumber,
      reason: completion.reason,
    });
  }
}
