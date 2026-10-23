import { Injectable } from '@nestjs/common';
import type {
  ServiceCompletionPort,
  ServicesCompleted,
} from '../../../route-scheduling/domain/ports/service-completion.port';
import { WasteRequestsService } from '../../waste-requests/application/waste-requests.service';

@Injectable()
export class WasteRequestCompletionAdapter implements ServiceCompletionPort {
  constructor(private readonly wasteRequests: WasteRequestsService) {}

  async onServicesCompleted(completion: ServicesCompleted): Promise<void> {
    await this.wasteRequests.closeForCompletedServices({
      organizationId: completion.organizationId,
      serviceIds: completion.serviceIds,
      tripId: completion.tripId,
      ticketNumber: completion.ticketNumber,
    });
  }
}
