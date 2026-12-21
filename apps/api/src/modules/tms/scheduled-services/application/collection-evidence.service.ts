import {
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { CollectionEvidence, WeighingTripEvidence } from '@repo/shared';
import { FileStorageService } from '../../../../common/storage/file-storage.service';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import {
  CLIENT_FINAL_DESTINATION_PORT,
  type ClientFinalDestinationPort,
} from '../../domain/ports/client-final-destination.port';
import type { ScheduledService } from '../../fixed-routes/domain/entities/scheduled-service.entity';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class CollectionEvidenceService {
  constructor(
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServices: ScheduledServiceRepositoryPort,
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory: ClientDirectoryPort,
    private readonly prisma: PrismaService,
    private readonly fileStorage: FileStorageService,
    @Optional()
    @Inject(CLIENT_FINAL_DESTINATION_PORT)
    private readonly finalDestination?: ClientFinalDestinationPort,
  ) {}

  async findForServices(
    organizationId: string,
    serviceIds: string[],
  ): Promise<WeighingTripEvidence[]> {
    const ids = [...new Set(serviceIds)];
    if (ids.length === 0) return [];
    const found = await this.scheduledServices.findByIds(organizationId, ids);
    const byId = new Map(found.map((service) => [service.id, service]));
    const services = ids
      .map((id) => byId.get(id))
      .filter((service): service is ScheduledService => service !== undefined);
    const [clientNames, parameterNames, disposalCells, weighedManifests] =
      await Promise.all([
        this.resolveClientNames(organizationId, services),
        this.resolveParameterNames(organizationId, services),
        this.resolveDisposalCells(organizationId, services),
        this.resolveWeighedManifests(organizationId, services),
      ]);
    return services.map((service) => ({
      scheduledServiceId: service.id,
      serviceNumber: service.serviceNumber,
      label: service.label,
      clientName: service.clientId
        ? (clientNames[service.clientId] ?? null)
        : null,
      collection: this.toEvidence(
        service,
        clientNames,
        parameterNames,
        disposalCells.get(service.id) ?? {},
        weighedManifests.get(service.id) ?? null,
      ),
    }));
  }

  private async resolveWeighedManifests(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<Map<string, string>> {
    const ids = services
      .filter((service) => service.result && !service.result.manifestNumber)
      .map((service) => service.id);
    if (ids.length === 0) return new Map();
    const entries = await this.prisma.weighingEntry.findMany({
      where: {
        organizationId,
        scheduledServiceId: { in: ids },
        wasteProfile: { manifestNumber: { not: null } },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        scheduledServiceId: true,
        wasteProfile: { select: { manifestNumber: true } },
      },
    });
    const byService = new Map<string, string[]>();
    for (const entry of entries) {
      const manifest = entry.wasteProfile?.manifestNumber?.trim();
      if (!manifest) continue;
      const list = byService.get(entry.scheduledServiceId) ?? [];
      if (!list.includes(manifest)) list.push(manifest);
      byService.set(entry.scheduledServiceId, list);
    }
    return new Map(
      [...byService].map(([serviceId, list]) => [serviceId, list.join(', ')]),
    );
  }

  async findOne(
    organizationId: string,
    serviceId: string | null,
  ): Promise<CollectionEvidence | null> {
    if (!serviceId) return null;
    const [evidence] = await this.findForServices(organizationId, [serviceId]);
    const collection = evidence?.collection ?? null;
    if (
      !collection ||
      (collection.photos.length === 0 &&
        !collection.signature &&
        !collection.receivedByName &&
        !collection.receivedByDocument)
    ) {
      return null;
    }
    return collection;
  }

  async getPhoto(
    organizationId: string,
    serviceId: string,
    photoId: string,
  ): Promise<{ absolutePath: string; mimeType: string }> {
    const [service] = await this.scheduledServices.findByIds(organizationId, [
      serviceId,
    ]);
    const result = service?.result;
    const evidence =
      result?.photos.find((item) => item.id === photoId) ??
      (result?.signature?.id === photoId ? result.signature : undefined);
    if (!evidence) {
      throw new NotFoundException('Evidencia no encontrada.');
    }
    return {
      absolutePath: this.fileStorage.resolvePath(evidence.storagePath),
      mimeType: evidence.mimeType,
    };
  }

  private toEvidence(
    service: ScheduledService,
    clientNames: Record<string, string>,
    parameterNames: Record<string, string>,
    disposalCells: Record<string, string>,
    weighedManifest: string | null,
  ): CollectionEvidence | null {
    const result = service.result;
    if (!result) return null;
    return {
      scheduledServiceId: service.id,
      serviceNumber: service.serviceNumber,
      clientName: service.clientId
        ? (clientNames[service.clientId] ?? null)
        : null,
      executionResult: result.executionResult,
      recordedAt: result.recordedAt.toISOString(),
      manifestNumber: result.manifestNumber ?? weighedManifest,
      receivedByName: result.receivedByName,
      receivedByDocument: result.receivedByDocument,
      signature: result.signature
        ? { id: result.signature.id, mimeType: result.signature.mimeType }
        : null,
      discharges: result.discharges.map((discharge) => ({
        wasteTypeName: parameterNames[discharge.wasteTypeId] ?? null,
        quantity: discharge.quantity,
        measurementUnitName: discharge.measurementUnitId
          ? (parameterNames[discharge.measurementUnitId] ?? null)
          : null,
        disposalCellName: disposalCells[discharge.wasteTypeId] ?? null,
      })),
      photos: [...result.photos]
        .sort((a, b) => a.position - b.position)
        .map((photo) => ({ id: photo.id, mimeType: photo.mimeType })),
    };
  }

  private async resolveDisposalCells(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<Map<string, Record<string, string>>> {
    const withResult = services.filter(
      (service) => (service.result?.discharges.length ?? 0) > 0,
    );
    const requestIds = [
      ...new Set(
        withResult
          .map((service) => service.externalRequestId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const routeIds = [
      ...new Set(
        withResult
          .map((service) => service.fixedRouteId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const [byRequest, routes, tripEntries] = await Promise.all([
      requestIds.length > 0 && this.finalDestination
        ? this.finalDestination.findRequestWasteTypeDisposalSiteIds(
            organizationId,
            requestIds,
          )
        : Promise.resolve({} as Record<string, Record<string, string>>),
      routeIds.length > 0
        ? this.prisma.routeTemplate.findMany({
            where: { organizationId, id: { in: routeIds } },
            select: { id: true, disposalSiteId: true },
          })
        : Promise.resolve(
            [] as { id: string; disposalSiteId: string | null }[],
          ),
      withResult.length > 0
        ? this.prisma.weighingEntry
            .findMany({
              where: {
                organizationId,
                scheduledServiceId: {
                  in: withResult.map((service) => service.id),
                },
                wasteProfile: { disposalSiteId: { not: null } },
              },
              select: {
                scheduledServiceId: true,
                wasteTypeId: true,
                wasteProfile: { select: { disposalSiteId: true } },
              },
            })
            .then((rows) =>
              rows.map((row) => ({
                scheduledServiceId: row.scheduledServiceId,
                wasteTypeId: row.wasteTypeId,
                disposalSiteId: row.wasteProfile?.disposalSiteId ?? null,
              })),
            )
        : Promise.resolve(
            [] as {
              scheduledServiceId: string;
              wasteTypeId: string;
              disposalSiteId: string | null;
            }[],
          ),
    ]);
    const routeSite = new Map(
      routes.map((route) => [route.id, route.disposalSiteId]),
    );
    const weighedSites = new Map<string, Record<string, string>>();
    for (const entry of tripEntries) {
      if (!entry.disposalSiteId) continue;
      const sites = weighedSites.get(entry.scheduledServiceId) ?? {};
      sites[entry.wasteTypeId] = entry.disposalSiteId;
      weighedSites.set(entry.scheduledServiceId, sites);
    }
    const siteIdsByService = new Map<string, Record<string, string>>();
    for (const service of withResult) {
      const requestSites =
        service.externalRequestId && byRequest[service.externalRequestId]
          ? byRequest[service.externalRequestId]
          : {};
      const fallback = service.fixedRouteId
        ? (routeSite.get(service.fixedRouteId) ?? null)
        : null;
      const weighed = weighedSites.get(service.id) ?? {};
      const sites: Record<string, string> = {};
      for (const discharge of service.result?.discharges ?? []) {
        const siteId =
          weighed[discharge.wasteTypeId] ??
          requestSites[discharge.wasteTypeId] ??
          fallback;
        if (siteId) sites[discharge.wasteTypeId] = siteId;
      }
      siteIdsByService.set(service.id, sites);
    }
    const siteIds = [
      ...new Set(
        [...siteIdsByService.values()].flatMap((sites) => Object.values(sites)),
      ),
    ];
    const result = new Map<string, Record<string, string>>();
    if (siteIds.length === 0) return result;
    const rows = await this.prisma.location.findMany({
      where: { organizationId, id: { in: siteIds } },
      select: { id: true, name: true },
    });
    const names = new Map(rows.map((row) => [row.id, row.name]));
    for (const [serviceId, sites] of siteIdsByService) {
      const cells: Record<string, string> = {};
      for (const [wasteTypeId, siteId] of Object.entries(sites)) {
        const name = names.get(siteId);
        if (name) cells[wasteTypeId] = name;
      }
      result.set(serviceId, cells);
    }
    return result;
  }

  private async resolveClientNames(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<Record<string, string>> {
    const clientIds = [
      ...new Set(
        services
          .map((service) => service.clientId)
          .filter((id): id is string => id !== null),
      ),
    ];
    if (clientIds.length === 0) return {};
    const clients = await this.clientDirectory.findOrganizationClients(
      organizationId,
      clientIds,
    );
    return Object.fromEntries(
      Object.entries(clients).map(([id, client]) => [id, client.name]),
    );
  }

  private async resolveParameterNames(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<Record<string, string>> {
    const ids = new Set<string>();
    for (const service of services) {
      for (const discharge of service.result?.discharges ?? []) {
        ids.add(discharge.wasteTypeId);
        if (discharge.measurementUnitId) ids.add(discharge.measurementUnitId);
      }
    }
    const uuids = [...ids].filter((id) => UUID_PATTERN.test(id));
    if (uuids.length === 0) return {};
    const [parameters, wasteTypes] = await Promise.all([
      this.prisma.parameter.findMany({
        where: { organizationId, id: { in: uuids } },
        select: { id: true, name: true },
      }),
      this.prisma.itemType.findMany({
        where: { organizationId, id: { in: uuids } },
        select: { id: true, name: true },
      }),
    ]);
    return Object.fromEntries(
      [...parameters, ...wasteTypes].map((row) => [row.id, row.name]),
    );
  }
}
