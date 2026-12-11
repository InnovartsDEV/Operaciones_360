import { Injectable } from '@nestjs/common';
import type {
  DisposalTripTicketStage,
  ClientPortalWeighing,
  ClientPortalWeighingRequest,
} from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { ClientTripSummaryService } from '../../../yms/disposal-trips/application/client-trip-summary.service';
import { requestIdsByService } from '../../waste-requests/infrastructure/persistence/request-ids-by-service';
import { asOrderStatus } from '../../waste-requests/domain/entities/waste-request.entity';

@Injectable()
export class ClientPortalWeighingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tripSummaries: ClientTripSummaryService,
  ) {}

  async getMyWeighing(
    userId: string,
    tripId: string,
  ): Promise<ClientPortalWeighing> {
    const accounts = await this.myAccounts(userId);
    const { organizationId, services, ...summary } =
      await this.tripSummaries.findForClient(accounts, tripId);
    const clientIds = accounts
      .filter((account) => account.organizationId === organizationId)
      .map((account) => account.clientId);
    const requestIdOf = await requestIdsByService(
      this.prisma,
      services.map((service) => service.scheduledServiceId),
    );
    const requests = await this.prisma.order.findMany({
      where: {
        organizationId,
        clientId: { in: clientIds },
        id: { in: [...new Set(requestIdOf.values())] },
      },
      select: { id: true, folio: true, status: true },
    });
    const requestById = new Map(
      requests.map((request) => [request.id, request]),
    );
    const requestByService = new Map<string, ClientPortalWeighingRequest>();
    for (const [serviceId, requestId] of requestIdOf) {
      const request = requestById.get(requestId);
      if (request) {
        requestByService.set(serviceId, {
          id: request.id,
          folio: request.folio,
          status: asOrderStatus(request.status),
        });
      }
    }
    return {
      ...summary,
      services: services.map((service) => ({
        ...service,
        wasteRequest: requestByService.get(service.scheduledServiceId) ?? null,
      })),
    };
  }

  async getMyWeighingPhoto(
    userId: string,
    tripId: string,
    serviceId: string,
    photoId: string,
  ): Promise<{ absolutePath: string; mimeType: string }> {
    const accounts = await this.myAccounts(userId);
    return this.tripSummaries.getClientPhoto(
      accounts,
      tripId,
      serviceId,
      photoId,
    );
  }

  async getMyTicket(
    userId: string,
    tripId: string,
    stage: DisposalTripTicketStage,
  ) {
    const accounts = await this.myAccounts(userId);
    return this.tripSummaries.getClientTicket(accounts, tripId, stage);
  }

  private myAccounts(userId: string) {
    return this.prisma.clientPortalAccount.findMany({
      where: { userId },
      select: { organizationId: true, clientId: true },
    });
  }
}
