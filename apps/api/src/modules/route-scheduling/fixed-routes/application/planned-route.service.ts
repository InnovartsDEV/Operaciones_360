import { Inject, Injectable, Optional } from '@nestjs/common';
import type {
  PlannedRoute,
  PlannedStop,
  PlannedStopLocationSource,
  UnplottedStop,
  UnplottedStopReason,
} from '@repo/shared';
import { pickServiceAddress } from './service-address.resolver';
import { RouteScheduleService } from './route-schedule.service';
import { parseServiceDate } from '../domain/parse-service-date';
import {
  FIXED_ROUTE_REPOSITORY,
  type FixedRouteRepositoryPort,
} from '../domain/ports/fixed-route.repository.port';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../domain/entities/scheduled-service.entity';
import type {
  FixedRoute,
  FixedRouteStop,
} from '../domain/entities/fixed-route.entity';
import {
  SERVICE_LOCATION_PORT,
  type ServiceLocationPort,
} from '../../domain/ports/service-location.port';
import {
  RECURRING_DEMAND_PORT,
  type RecurringDemandPort,
} from '../../domain/ports/recurring-demand.port';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import { isNativeExternalRequestId } from '../../domain/external-request-id';

const MAX_CLIENT_ESTIMATE_LOOKUPS = 25;

export type ResolvedLocation = {
  lat: number;
  lng: number;
  locationSource: PlannedStopLocationSource;
  address: string | null;
};

export type ServiceLocationCandidate = {
  service: ScheduledService;
  stop: FixedRouteStop | undefined;
  route: FixedRoute | undefined;
  located?: ResolvedLocation;
  provisionalAddress: string | null;
  unplottedReason?: UnplottedStopReason;
};

export type LocatedServices = {
  candidates: ServiceLocationCandidate[];
  routesById: Map<string, FixedRoute>;
};

function distinct<T>(values: T[]): T[] {
  return Array.from(new Set(values));
}

function parseMinutes(pickupTime: string | null): number {
  if (!pickupTime) return Number.POSITIVE_INFINITY;
  const match = /^(\d{1,2}):(\d{2})$/.exec(pickupTime);
  if (!match) return Number.POSITIVE_INFINITY;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (Number.isNaN(hours) || Number.isNaN(minutes))
    return Number.POSITIVE_INFINITY;
  return hours * 60 + minutes;
}

@Injectable()
export class PlannedRouteService {
  constructor(
    private readonly routeScheduleService: RouteScheduleService,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServiceRepository: ScheduledServiceRepositoryPort,
    @Inject(FIXED_ROUTE_REPOSITORY)
    private readonly fixedRouteRepository: FixedRouteRepositoryPort,
    @Optional()
    @Inject(SERVICE_LOCATION_PORT)
    private readonly serviceLocation?: ServiceLocationPort,
    @Optional()
    @Inject(RECURRING_DEMAND_PORT)
    private readonly recurringDemand?: RecurringDemandPort,
    @Optional()
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory?: ClientDirectoryPort,
  ) {}

  async getPlannedRoute(
    organizationId: string,
    dateParam: string,
    vehicleId: string,
  ): Promise<PlannedRoute> {
    const date = parseServiceDate(dateParam);
    await this.routeScheduleService.materializeForDate(organizationId, date);

    const services = await this.scheduledServiceRepository.findByVehicleAndDate(
      organizationId,
      vehicleId,
      date,
    );

    const { candidates, routesById } = await this.locateServices(
      organizationId,
      services,
    );

    const clientIds = distinct(
      candidates
        .map((c) => c.service.clientId)
        .filter((id): id is string => id !== null),
    );
    const nameEntries = this.clientDirectory
      ? await Promise.all(
          clientIds.map(
            async (clientId) =>
              [
                clientId,
                await this.clientDirectory!.findClientName(clientId),
              ] as const,
          ),
        )
      : [];
    const nameByClientId = new Map(nameEntries);

    const distinctRouteIds = distinct(
      candidates
        .filter((c) => c.service.sourceType === 'FIXED_ROUTE')
        .map((c) => c.service.fixedRouteId as string),
    ).sort();
    const routeRankById = new Map(
      distinctRouteIds.map((id, index) => [id, index]),
    );

    const located = candidates.filter((c) => c.located);
    located.sort((a, b) => {
      const groupA = a.service.sourceType === 'FIXED_ROUTE' ? 0 : 1;
      const groupB = b.service.sourceType === 'FIXED_ROUTE' ? 0 : 1;
      if (groupA !== groupB) return groupA - groupB;

      if (groupA === 0) {
        const rankA = routeRankById.get(a.service.fixedRouteId as string) ?? 0;
        const rankB = routeRankById.get(b.service.fixedRouteId as string) ?? 0;
        if (rankA !== rankB) return rankA - rankB;
        const orderA = a.stop?.order ?? 0;
        const orderB = b.stop?.order ?? 0;
        if (orderA !== orderB) return orderA - orderB;
        return a.service.id.localeCompare(b.service.id);
      }

      const minutesA = parseMinutes(a.service.pickupTime);
      const minutesB = parseMinutes(b.service.pickupTime);
      if (minutesA !== minutesB) return minutesA - minutesB;
      const createdA = a.service.createdAt.getTime();
      const createdB = b.service.createdAt.getTime();
      if (createdA !== createdB) return createdA - createdB;
      return a.service.id.localeCompare(b.service.id);
    });

    const plannedStops: PlannedStop[] = located.map((candidate, index) => ({
      sequence: index + 1,
      scheduledServiceId: candidate.service.id,
      sourceType: candidate.service.sourceType,
      fixedRouteId: candidate.service.fixedRouteId,
      fixedRouteName: candidate.route?.name ?? null,
      fixedRouteStopId: candidate.service.fixedRouteStopId,
      fixedRouteOrder: candidate.stop?.order ?? null,
      clientId: candidate.service.clientId,
      clientName: candidate.service.clientId
        ? (nameByClientId.get(candidate.service.clientId) ?? null)
        : null,
      label: candidate.service.label,
      serviceNumber: candidate.service.serviceNumber,
      pickupTime: candidate.service.pickupTime,
      durationMinutes: candidate.service.durationMinutes,
      estimatedLoad: candidate.service.estimatedLoad,
      address: candidate.located!.address,
      lat: candidate.located!.lat,
      lng: candidate.located!.lng,
      locationSource: candidate.located!.locationSource,
    }));

    const unplotted: UnplottedStop[] = candidates
      .filter((c) => !c.located)
      .map((candidate) => ({
        scheduledServiceId: candidate.service.id,
        sourceType: candidate.service.sourceType,
        clientId: candidate.service.clientId,
        clientName: candidate.service.clientId
          ? (nameByClientId.get(candidate.service.clientId) ?? null)
          : null,
        label: candidate.service.label,
        serviceNumber: candidate.service.serviceNumber,
        pickupTime: candidate.service.pickupTime,
        reason: candidate.unplottedReason ?? 'no_coordinates',
      }));

    return {
      date: date.toISOString().slice(0, 10),
      vehicleId,
      stops: plannedStops,
      unplotted,
      routes: distinctRouteIds.map((id) => {
        const route = routesById.get(id);
        return {
          id,
          name: route?.name ?? null,
          disposalSiteId: route?.disposalSiteId ?? null,
        };
      }),
    };
  }

  async locateRouteStops(
    organizationId: string,
    route: FixedRoute,
  ): Promise<{
    locations: Map<string, ResolvedLocation>;
    addresses: Map<string, string | null>;
    clientNames: Map<string, string>;
  }> {
    const locations = new Map<string, ResolvedLocation>();
    const addresses = new Map<string, string | null>();
    const needReference = route.stops.filter(
      (stop) => stop.lat === null || stop.lng === null || !stop.address,
    );

    const referenceClientIds = distinct(needReference.map((s) => s.clientId));
    const estimateClientIds = new Set(
      distinct(
        needReference
          .filter((stop) => stop.lat === null || stop.lng === null)
          .map((s) => s.clientId),
      ).slice(0, MAX_CLIENT_ESTIMATE_LOOKUPS),
    );
    const referenceByClientId =
      this.recurringDemand && referenceClientIds.length > 0
        ? await this.recurringDemand.findClientRecurringReferences(
            organizationId,
            referenceClientIds,
          )
        : {};

    for (const stop of route.stops) {
      const ref = referenceByClientId[stop.clientId];
      const address = pickServiceAddress({
        stopAddress: stop.address,
        reference: ref,
      });
      addresses.set(stop.id, address);
      if (stop.lat !== null && stop.lng !== null) {
        locations.set(stop.id, {
          lat: stop.lat,
          lng: stop.lng,
          locationSource: 'stop',
          address,
        });
      } else if (
        ref &&
        ref.lat !== null &&
        ref.lng !== null &&
        estimateClientIds.has(stop.clientId)
      ) {
        locations.set(stop.id, {
          lat: ref.lat,
          lng: ref.lng,
          locationSource: 'client_estimate',
          address,
        });
      }
    }

    const clientNames = new Map<string, string>();
    const clientIds = distinct(route.stops.map((s) => s.clientId));
    if (this.clientDirectory && clientIds.length > 0) {
      const names = await this.clientDirectory.findClientNames(clientIds);
      for (const [id, name] of Object.entries(names)) {
        clientNames.set(id, name);
      }
    }

    return { locations, addresses, clientNames };
  }

  async locateServices(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<LocatedServices> {
    const stopIds = distinct(
      services
        .map((s) => s.fixedRouteStopId)
        .filter((id): id is string => id !== null),
    );
    const routeIds = distinct(
      services
        .map((s) => s.fixedRouteId)
        .filter((id): id is string => id !== null),
    );

    const [stops, routes] = await Promise.all([
      this.fixedRouteRepository.findStopsByIds(stopIds),
      this.fixedRouteRepository.findByIds(routeIds),
    ]);
    const stopsById = new Map(stops.map((stop) => [stop.id, stop]));
    const routesById = new Map(routes.map((route) => [route.id, route]));

    const externalIds = distinct(
      services
        .map((s) => s.externalRequestId)
        .filter(
          (id): id is string => id !== null && !isNativeExternalRequestId(id),
        ),
    );
    const locations = this.serviceLocation
      ? await this.serviceLocation.findServiceLocations(
          organizationId,
          externalIds,
        )
      : {};

    const candidates: ServiceLocationCandidate[] = services.map((service) => {
      const stop = service.fixedRouteStopId
        ? stopsById.get(service.fixedRouteStopId)
        : undefined;
      const route = service.fixedRouteId
        ? routesById.get(service.fixedRouteId)
        : undefined;

      const location =
        service.externalRequestId &&
        !isNativeExternalRequestId(service.externalRequestId)
          ? locations[service.externalRequestId]
          : undefined;
      const provisionalAddress = pickServiceAddress({
        requestAddress: location?.address,
        stopAddress: stop?.address,
      });

      if (stop && stop.lat !== null && stop.lng !== null) {
        return {
          service,
          stop,
          route,
          provisionalAddress,
          located: {
            lat: stop.lat,
            lng: stop.lng,
            locationSource: 'stop',
            address: provisionalAddress,
          },
        };
      }

      if (location && location.lat !== null && location.lng !== null) {
        return {
          service,
          stop,
          route,
          provisionalAddress,
          located: {
            lat: location.lat,
            lng: location.lng,
            locationSource: 'request',
            address: provisionalAddress,
          },
        };
      }

      if (!service.clientId) {
        return {
          service,
          stop,
          route,
          provisionalAddress,
          unplottedReason: 'no_client',
        };
      }

      return { service, stop, route, provisionalAddress };
    });

    const estimateCandidateClientIds = distinct(
      candidates
        .filter((c) => !c.located && !c.unplottedReason && c.service.clientId)
        .map((c) => c.service.clientId as string),
    );
    const lookupClientIds = estimateCandidateClientIds.slice(
      0,
      MAX_CLIENT_ESTIMATE_LOOKUPS,
    );
    const overLimitClientIds = new Set(
      estimateCandidateClientIds.slice(MAX_CLIENT_ESTIMATE_LOOKUPS),
    );

    const referenceClientIds = distinct([
      ...lookupClientIds,
      ...candidates
        .filter((c) => c.service.clientId && !c.provisionalAddress)
        .map((c) => c.service.clientId as string),
    ]);
    const referenceByClientId =
      this.recurringDemand && referenceClientIds.length > 0
        ? await this.recurringDemand.findClientRecurringReferences(
            organizationId,
            referenceClientIds,
          )
        : {};

    for (const candidate of candidates) {
      const clientId = candidate.service.clientId;
      const ref = clientId ? referenceByClientId[clientId] : undefined;
      if (ref && !candidate.provisionalAddress) {
        const address = pickServiceAddress({ reference: ref });
        candidate.provisionalAddress = address;
        if (candidate.located) candidate.located.address = address;
      }

      if (candidate.located || candidate.unplottedReason) continue;

      if (overLimitClientIds.has(clientId as string)) {
        candidate.unplottedReason = 'estimate_limit';
        continue;
      }

      if (ref && ref.lat !== null && ref.lng !== null) {
        candidate.located = {
          lat: ref.lat,
          lng: ref.lng,
          locationSource: 'client_estimate',
          address: candidate.provisionalAddress,
        };
        continue;
      }

      candidate.unplottedReason = 'no_coordinates';
    }

    return { candidates, routesById };
  }
}
