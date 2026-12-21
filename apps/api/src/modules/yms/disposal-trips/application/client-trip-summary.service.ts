import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  parkEntryTypeOf,
  sortParkEntryTypes,
  type ClientPortalWeighingLink,
  type DisposalTripTicketStage,
  type ClientPortalWeighing,
  type ClientPortalWeighingService,
  type CodeNameRef,
} from '@repo/shared';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../../../tms/fixed-routes/domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../../../tms/fixed-routes/domain/entities/scheduled-service.entity';
import { CollectionEvidenceService } from '../../../tms/scheduled-services/application/collection-evidence.service';
import type { DisposalTrip } from '../domain/entities/disposal-trip.entity';
import {
  DisposalTripTicketService,
  type GeneratedTicket,
} from './disposal-trip-ticket.service';
import {
  DISPOSAL_TRIP_REPOSITORY,
  type DisposalTripRepositoryPort,
} from '../domain/ports/disposal-trip.repository.port';

export type ClientTripService = Omit<
  ClientPortalWeighingService,
  'wasteRequest'
>;

export type ClientTripSummary = Omit<ClientPortalWeighing, 'services'> & {
  organizationId: string;
  services: ClientTripService[];
};

export interface ClientTripAccount {
  organizationId: string;
  clientId: string;
}

function distinctIds(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => !!value))];
}

@Injectable()
export class ClientTripSummaryService {
  constructor(
    @Inject(DISPOSAL_TRIP_REPOSITORY)
    private readonly disposalTrips: DisposalTripRepositoryPort,
    private readonly collectionEvidence: CollectionEvidenceService,
    private readonly ticketService: DisposalTripTicketService,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServices: ScheduledServiceRepositoryPort,
  ) {}

  async findWeighingForService(
    organizationId: string,
    scheduledServiceId: string | null,
  ): Promise<ClientPortalWeighingLink | null> {
    if (!scheduledServiceId) return null;
    const trip = await this.disposalTrips.findWeighedByScheduledService(
      organizationId,
      scheduledServiceId,
    );
    if (!trip || trip.entryWeight === null) return null;
    return {
      organizationId: trip.organizationId,
      tripId: trip.id,
      ticketNumber: trip.ticketNumber,
      status: trip.status,
      entryAt: trip.entryAt?.toISOString() ?? null,
      exitAt: trip.exitAt?.toISOString() ?? null,
    };
  }

  async getClientTicket(
    accounts: ClientTripAccount[],
    tripId: string,
    stage: DisposalTripTicketStage,
  ): Promise<GeneratedTicket> {
    const { trip } = await this.findOwnedTrip(accounts, tripId);
    return this.ticketService.generate(trip.organizationId, trip.id, stage);
  }

  async findForClient(
    accounts: ClientTripAccount[],
    tripId: string,
  ): Promise<ClientTripSummary> {
    const { trip, clientIds } = await this.findOwnedTrip(accounts, tripId);
    const organizationId = trip.organizationId;
    const entries = trip.entries.filter(
      (entry) => entry.clientId !== null && clientIds.has(entry.clientId),
    );
    const vehicleTypeIds = await this.disposalTrips.findVehicleTypeIds(
      organizationId,
      [trip.vehicleId],
    );
    const vehicleTypeId = vehicleTypeIds[trip.vehicleId] ?? null;
    const siteIds = distinctIds(entries.map((entry) => entry.disposalSiteId));
    const serviceIds = distinctIds(
      entries.map((entry) => entry.scheduledServiceId),
    );
    const [
      parameterNames,
      treatmentNames,
      sites,
      driverNames,
      evidence,
      services,
    ] = await Promise.all([
      this.disposalTrips.findParameterNames(
        organizationId,
        distinctIds([
          vehicleTypeId,
          ...entries.map((entry) => entry.wasteTypeId),
          ...entries.flatMap((entry) =>
            entry.originId ? [entry.originId] : [],
          ),
        ]),
      ),
      this.disposalTrips.findTreatmentNames(
        organizationId,
        distinctIds(entries.map((entry) => entry.treatmentId)),
      ),
      siteIds.length > 0
        ? this.disposalTrips.findDisposalSites(organizationId, siteIds)
        : Promise.resolve({} as Record<string, CodeNameRef>),
      trip.driverId
        ? this.disposalTrips.findDriverNames(organizationId, [trip.driverId])
        : Promise.resolve({} as Record<string, string>),
      this.collectionEvidence.findForServices(
        organizationId,
        entries.map((entry) => entry.scheduledServiceId),
      ),
      serviceIds.length > 0
        ? this.scheduledServices.findByIds(organizationId, serviceIds)
        : Promise.resolve([] as ScheduledService[]),
    ]);
    const evidenceByService = new Map(
      evidence.map((item) => [item.scheduledServiceId, item.collection]),
    );
    const isFinalized = trip.status === 'FINALIZADO';

    return {
      organizationId,
      tripId: trip.id,
      ticketNumber: trip.ticketNumber,
      status: trip.status,
      plate: trip.plate,
      vehicleTypeName: vehicleTypeId
        ? (parameterNames[vehicleTypeId] ?? null)
        : null,
      driverName: trip.driverId ? (driverNames[trip.driverId] ?? null) : null,
      entryAt: trip.entryAt?.toISOString() ?? null,
      entryWeight: trip.entryWeight,
      exitAt: isFinalized ? (trip.exitAt?.toISOString() ?? null) : null,
      exitWeight: isFinalized ? trip.exitWeight : null,
      netWeight: isFinalized ? trip.netWeight : null,
      tareWeight: isFinalized ? trip.tareWeight : null,
      netWeightMethod: trip.netWeightMethod,
      unloadedAt: trip.unloadedAt?.toISOString() ?? null,
      sharedTrip: entries.length < trip.entries.length,
      parkEntryTypes: sortParkEntryTypes(services.map(parkEntryTypeOf)),
      services: entries.map((entry) => {
        const collection = evidenceByService.get(entry.scheduledServiceId);
        return {
          scheduledServiceId: entry.scheduledServiceId,
          wasteTypeName: parameterNames[entry.wasteTypeId] ?? null,
          originName:
            entry.originAddress ??
            (entry.originId ? (parameterNames[entry.originId] ?? null) : null),
          treatmentName: treatmentNames[entry.treatmentId] ?? null,
          disposalSiteName: entry.disposalSiteId
            ? (sites[entry.disposalSiteId]?.name ?? null)
            : null,
          generatorName: entry.generatorName,
          generatorDocument: entry.generatorDocument,
          manifestNumber: entry.manifestNumber,
          collectionEvidence:
            collection && collection.photos.length > 0 ? collection : null,
        };
      }),
    };
  }

  async getClientPhoto(
    accounts: ClientTripAccount[],
    tripId: string,
    serviceId: string,
    photoId: string,
  ): Promise<{ absolutePath: string; mimeType: string }> {
    const { trip, clientIds } = await this.findOwnedTrip(accounts, tripId);
    const belongs = trip.entries.some(
      (entry) =>
        entry.scheduledServiceId === serviceId &&
        entry.clientId !== null &&
        clientIds.has(entry.clientId),
    );
    if (!belongs) {
      throw new NotFoundException('Evidencia no encontrada.');
    }
    return this.collectionEvidence.getPhoto(
      trip.organizationId,
      serviceId,
      photoId,
    );
  }

  private async findOwnedTrip(
    accounts: ClientTripAccount[],
    tripId: string,
  ): Promise<{ trip: DisposalTrip; clientIds: Set<string> }> {
    const clientsByOrg = new Map<string, Set<string>>();
    for (const account of accounts) {
      const ids = clientsByOrg.get(account.organizationId) ?? new Set<string>();
      ids.add(account.clientId);
      clientsByOrg.set(account.organizationId, ids);
    }
    for (const [organizationId, clientIds] of clientsByOrg) {
      const trip = await this.disposalTrips.findById(organizationId, tripId);
      if (!trip) continue;
      const owned =
        trip.status !== 'PENDIENTE_INGRESO' &&
        trip.entryWeight !== null &&
        trip.entries.some(
          (entry) => entry.clientId !== null && clientIds.has(entry.clientId),
        );
      if (owned) return { trip, clientIds };
    }
    throw new NotFoundException('Pesaje no encontrado.');
  }
}
