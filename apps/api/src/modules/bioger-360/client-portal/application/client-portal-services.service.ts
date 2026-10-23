import { Injectable } from '@nestjs/common';
import type {
  ClientPortalService,
  ClientPortalServiceDetail,
  ClientPortalServiceTab,
  ClientPortalServiceWaste,
  ClientPortalWeighingRequest,
} from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  ClientServicesService,
  type ClientServiceSummary,
} from '../../../route-scheduling/scheduled-services/application/client-services.service';
import { ClientTripSummaryService } from '../../../route-scheduling/disposal-trips/application/client-trip-summary.service';

type RequestLink = ClientPortalWeighingRequest & {
  wastes: ClientPortalServiceWaste[];
};

@Injectable()
export class ClientPortalServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clientServices: ClientServicesService,
    private readonly tripSummaries: ClientTripSummaryService,
  ) {}

  async list(
    userId: string,
    tab: ClientPortalServiceTab,
  ): Promise<ClientPortalService[]> {
    const accounts = await this.myAccounts(userId);
    const services = await this.clientServices.listForClient(accounts, tab);
    const requests = await this.requestsByService(services);
    return services.map((service) =>
      this.toPortalService(service, requests.get(service.id)),
    );
  }

  async findOne(
    userId: string,
    serviceId: string,
  ): Promise<ClientPortalServiceDetail> {
    const accounts = await this.myAccounts(userId);
    const {
      collectionEvidence,
      confirmedAt,
      startedAt,
      arrivedAt,
      completedAt,
      ...service
    } = await this.clientServices.findForClient(accounts, serviceId);
    const [requests, weighing] = await Promise.all([
      this.requestsByService([service]),
      this.tripSummaries.findWeighingForService(
        service.organizationId,
        service.id,
      ),
    ]);
    return {
      ...this.toPortalService(service, requests.get(service.id)),
      confirmedAt,
      startedAt,
      arrivedAt,
      completedAt,
      collectionEvidence,
      weighing,
    };
  }

  async getPhoto(
    userId: string,
    serviceId: string,
    photoId: string,
  ): Promise<{ absolutePath: string; mimeType: string }> {
    const accounts = await this.myAccounts(userId);
    return this.clientServices.getClientPhoto(accounts, serviceId, photoId);
  }

  private toPortalService(
    service: ClientServiceSummary,
    request: RequestLink | undefined,
  ): ClientPortalService {
    return {
      id: service.id,
      serviceNumber: service.serviceNumber,
      serviceDate: service.serviceDate,
      pickupTime: service.pickupTime,
      status: service.status,
      fixedRouteName: service.fixedRouteName,
      wasteRequest: request
        ? { id: request.id, folio: request.folio, status: request.status }
        : null,
      wastes:
        request && request.wastes.length > 0
          ? request.wastes
          : service.wasteTypeNames.map((name) => ({
              wasteTypeName: name,
              quantity: null,
              unitName: null,
            })),
    };
  }

  private async requestsByService(
    services: ClientServiceSummary[],
  ): Promise<Map<string, RequestLink>> {
    const result = new Map<string, RequestLink>();
    if (services.length === 0) return result;
    const requests = await this.prisma.wasteRequest.findMany({
      where: {
        OR: services.map((service) => ({
          organizationId: service.organizationId,
          clientId: service.clientId,
          scheduledServiceId: service.id,
        })),
        deletedAt: null,
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        folio: true,
        status: true,
        scheduledServiceId: true,
        items: {
          select: {
            approximateQuantity: true,
            measurementUnitId: true,
            wasteType: { select: { name: true } },
          },
        },
      },
    });
    const unitIds = [
      ...new Set(
        requests.flatMap((request) =>
          request.items.map((item) => item.measurementUnitId),
        ),
      ),
    ];
    const units =
      unitIds.length > 0
        ? await this.prisma.parameter.findMany({
            where: { id: { in: unitIds } },
            select: { id: true, name: true },
          })
        : [];
    const unitNames = new Map(units.map((unit) => [unit.id, unit.name]));
    for (const request of requests) {
      if (
        !request.scheduledServiceId ||
        result.has(request.scheduledServiceId)
      ) {
        continue;
      }
      result.set(request.scheduledServiceId, {
        id: request.id,
        folio: request.folio,
        status: request.status,
        wastes: request.items.map((item) => ({
          wasteTypeName: item.wasteType.name,
          quantity: Number(item.approximateQuantity),
          unitName: unitNames.get(item.measurementUnitId) ?? null,
        })),
      });
    }
    return result;
  }

  private myAccounts(userId: string) {
    return this.prisma.clientPortalAccount.findMany({
      where: { userId },
      select: { organizationId: true, clientId: true },
    });
  }
}
