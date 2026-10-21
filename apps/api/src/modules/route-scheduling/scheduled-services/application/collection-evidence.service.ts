import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CollectionEvidence, WeighingTripEvidence } from '@repo/shared';
import { FileStorageService } from '../../../../common/storage/file-storage.service';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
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
    const [clientNames, parameterNames] = await Promise.all([
      this.resolveClientNames(organizationId, services),
      this.resolveParameterNames(organizationId, services),
    ]);
    return services.map((service) => ({
      scheduledServiceId: service.id,
      serviceNumber: service.serviceNumber,
      label: service.label,
      clientName: service.clientId
        ? (clientNames[service.clientId] ?? null)
        : null,
      collection: this.toEvidence(service, clientNames, parameterNames),
    }));
  }

  async findOne(
    organizationId: string,
    serviceId: string | null,
  ): Promise<CollectionEvidence | null> {
    if (!serviceId) return null;
    const [evidence] = await this.findForServices(organizationId, [serviceId]);
    const collection = evidence?.collection ?? null;
    if (!collection || collection.photos.length === 0) return null;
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
    const photo = service?.result?.photos.find((item) => item.id === photoId);
    if (!photo) {
      throw new NotFoundException('Evidencia no encontrada.');
    }
    return {
      absolutePath: this.fileStorage.resolvePath(photo.storagePath),
      mimeType: photo.mimeType,
    };
  }

  private toEvidence(
    service: ScheduledService,
    clientNames: Record<string, string>,
    parameterNames: Record<string, string>,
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
      manifestNumber: result.manifestNumber,
      discharges: result.discharges.map((discharge) => ({
        wasteTypeName: parameterNames[discharge.wasteTypeId] ?? null,
        quantity: discharge.quantity,
        measurementUnitName: discharge.measurementUnitId
          ? (parameterNames[discharge.measurementUnitId] ?? null)
          : null,
      })),
      photos: [...result.photos]
        .sort((a, b) => a.position - b.position)
        .map((photo) => ({ id: photo.id, mimeType: photo.mimeType })),
    };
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
      this.prisma.tipoResiduo.findMany({
        where: { organizationId, id: { in: uuids } },
        select: { id: true, name: true },
      }),
    ]);
    return Object.fromEntries(
      [...parameters, ...wasteTypes].map((row) => [row.id, row.name]),
    );
  }
}
