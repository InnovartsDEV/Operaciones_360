import { Injectable } from '@nestjs/common';
import type {
  ClientPortalService,
  ClientPortalServiceDetail,
  ClientPortalServiceTab,
  ClientPortalServiceWaste,
  ClientPortalWeighingRequest,
} from '@repo/shared';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { RouteScheduleService } from '../../../tms/fixed-routes/application/route-schedule.service';
import {
  ClientServicesService,
  type ClientServiceSummary,
} from '../../../tms/scheduled-services/application/client-services.service';
import { ClientTripSummaryService } from '../../../yms/disposal-trips/application/client-trip-summary.service';
import { requestIdsByService } from '../../waste-requests/infrastructure/persistence/request-ids-by-service';
import { asOrderStatus } from '../../waste-requests/domain/entities/waste-request.entity';

type ServiceEnrichment = {
  references: Map<string, string>;
  units: Map<string, string>;
};

type RequestLink = ClientPortalWeighingRequest & {
  wastes: ClientPortalServiceWaste[];
};

@Injectable()
export class ClientPortalServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clientServices: ClientServicesService,
    private readonly tripSummaries: ClientTripSummaryService,
    private readonly routeSchedule: RouteScheduleService,
  ) {}

  async list(
    userId: string,
    tab: ClientPortalServiceTab,
  ): Promise<ClientPortalService[]> {
    const accounts = await this.myAccounts(userId);
    if (tab === 'activos') await this.materializeClientRoutes(accounts);
    const services = await this.clientServices.listForClient(accounts, tab);
    const [requests, enrichment] = await Promise.all([
      this.requestsByService(services),
      this.enrichServices(services),
    ]);
    return services.map((service) =>
      this.toPortalService(service, requests.get(service.id), enrichment),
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
    const [requests, enrichment, weighing] = await Promise.all([
      this.requestsByService([service]),
      this.enrichServices([service]),
      this.tripSummaries.findWeighingForService(
        service.organizationId,
        service.id,
      ),
    ]);
    return {
      ...this.toPortalService(service, requests.get(service.id), enrichment),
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

  private async enrichServices(
    services: ClientServiceSummary[],
  ): Promise<ServiceEnrichment> {
    const referenceIds = [
      ...new Set(
        services
          .map((service) => service.referenceWasteRequestId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const unitIds = [
      ...new Set(
        services.flatMap((service) =>
          service.declaredWastes
            .map((waste) => waste.measurementUnitId)
            .filter((id): id is string => id !== null),
        ),
      ),
    ];
    const references: { id: string; folio: string }[] =
      referenceIds.length > 0
        ? await this.prisma.order.findMany({
            where: { id: { in: referenceIds } },
            select: { id: true, folio: true },
          })
        : [];
    const units: { id: string; name: string }[] =
      unitIds.length > 0
        ? await this.prisma.parameter.findMany({
            where: { id: { in: unitIds } },
            select: { id: true, name: true },
          })
        : [];
    return {
      references: new Map(references.map((item) => [item.id, item.folio])),
      units: new Map(units.map((unit) => [unit.id, unit.name])),
    };
  }

  private toPortalService(
    service: ClientServiceSummary,
    request: RequestLink | undefined,
    enrichment: ServiceEnrichment,
  ): ClientPortalService {
    const declared = service.declaredWastes.filter(
      (waste) => waste.quantity !== null,
    );
    const referenceFolio = service.referenceWasteRequestId
      ? enrichment.references.get(service.referenceWasteRequestId)
      : undefined;
    return {
      id: service.id,
      serviceNumber: service.serviceNumber,
      serviceDate: service.serviceDate,
      pickupTime: service.pickupTime,
      status: service.status,
      fixedRouteName: service.fixedRouteName,
      isClientDelivery: service.isClientDelivery,
      vehicleId: service.vehicleId,
      driverId: service.driverId,
      wasteRequest: request
        ? {
            id: request.id,
            folio: request.folio,
            status: asOrderStatus(request.status),
          }
        : null,
      referenceRequest:
        service.referenceWasteRequestId && referenceFolio
          ? { id: service.referenceWasteRequestId, folio: referenceFolio }
          : null,
      wastes:
        request && request.wastes.length > 0
          ? request.wastes
          : declared.length > 0
            ? declared.map((waste) => ({
                wasteTypeName: waste.wasteTypeName,
                quantity: waste.quantity,
                unitName: waste.measurementUnitId
                  ? (enrichment.units.get(waste.measurementUnitId) ?? null)
                  : null,
              }))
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
    const requestIdOf = await requestIdsByService(
      this.prisma,
      services.map((service) => service.id),
    );
    if (requestIdOf.size === 0) return result;
    const requests = await this.prisma.order.findMany({
      where: {
        id: { in: [...new Set(requestIdOf.values())] },
        OR: services.map((service) => ({
          organizationId: service.organizationId,
          clientId: service.clientId,
        })),
        deletedAt: null,
      },
      select: {
        id: true,
        folio: true,
        status: true,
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
    const requestById = new Map(
      requests.map((request) => [request.id, request]),
    );
    for (const [serviceId, requestId] of requestIdOf) {
      const request = requestById.get(requestId);
      if (!request) continue;
      result.set(serviceId, {
        id: request.id,
        folio: request.folio,
        status: asOrderStatus(request.status),
        wastes: request.items.map((item) => ({
          wasteTypeName: item.wasteType.name,
          quantity: Number(item.approximateQuantity),
          unitName: unitNames.get(item.measurementUnitId) ?? null,
        })),
      });
    }
    return result;
  }

  private async materializeClientRoutes(
    accounts: { organizationId: string; clientId: string }[],
  ) {
    if (accounts.length === 0) return;
    const routes = await this.prisma.routeTemplate.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        OR: accounts.map((account) => ({
          organizationId: account.organizationId,
          clientId: account.clientId,
        })),
      },
      select: { organizationId: true },
    });
    const organizationIds = [
      ...new Set(routes.map((route) => route.organizationId)),
    ];
    if (organizationIds.length === 0) return;
    const today = bogotaTodayDate();
    for (const organizationId of organizationIds) {
      for (let offset = 0; offset < 14; offset++) {
        const date = new Date(today);
        date.setUTCDate(date.getUTCDate() + offset);
        await this.routeSchedule.materializeForDate(organizationId, date);
      }
    }
  }

  private myAccounts(userId: string) {
    return this.prisma.clientPortalAccount.findMany({
      where: { userId },
      select: { organizationId: true, clientId: true },
    });
  }
}
