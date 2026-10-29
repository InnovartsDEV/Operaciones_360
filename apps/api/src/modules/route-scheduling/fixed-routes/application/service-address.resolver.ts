import { Inject, Injectable, Optional } from '@nestjs/common';
import type { ScheduledService } from '../domain/entities/scheduled-service.entity';
import type { FixedRouteStop } from '../domain/entities/fixed-route.entity';
import {
  FIXED_ROUTE_REPOSITORY,
  type FixedRouteRepositoryPort,
} from '../domain/ports/fixed-route.repository.port';
import { isNativeExternalRequestId } from '../../domain/external-request-id';
import {
  SERVICE_LOCATION_PORT,
  type ExternalServiceLocation,
  type ServiceLocationPort,
} from '../../domain/ports/service-location.port';
import {
  RECURRING_DEMAND_PORT,
  type ClientRecurringReference,
  type RecurringDemandPort,
} from '../../domain/ports/recurring-demand.port';

export function requestExternalId(service: ScheduledService): string | null {
  const externalId = service.externalRequestId;
  return externalId && !isNativeExternalRequestId(externalId)
    ? externalId
    : null;
}

export function pickServiceAddress(sources: {
  requestAddress?: string | null;
  stopAddress?: string | null;
  reference?: Pick<
    ClientRecurringReference,
    'clientAddress' | 'address'
  > | null;
}): string | null {
  return (
    sources.requestAddress ||
    sources.stopAddress ||
    sources.reference?.clientAddress ||
    sources.reference?.address ||
    null
  );
}

@Injectable()
export class ServiceAddressResolver {
  constructor(
    @Inject(FIXED_ROUTE_REPOSITORY)
    private readonly fixedRoutes: FixedRouteRepositoryPort,
    @Optional()
    @Inject(SERVICE_LOCATION_PORT)
    private readonly serviceLocation?: ServiceLocationPort,
    @Optional()
    @Inject(RECURRING_DEMAND_PORT)
    private readonly recurringDemand?: RecurringDemandPort,
  ) {}

  async resolve(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<Map<string, string | null>> {
    const result = new Map<string, string | null>();
    if (services.length === 0) return result;

    const stopIds = [
      ...new Set(
        services
          .map((service) => service.fixedRouteStopId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const externalIds = [
      ...new Set(
        services
          .map(requestExternalId)
          .filter((id): id is string => id !== null),
      ),
    ];

    const [stops, locations] = await Promise.all([
      stopIds.length > 0
        ? this.fixedRoutes.findStopsByIds(stopIds)
        : Promise.resolve<FixedRouteStop[]>([]),
      this.serviceLocation && externalIds.length > 0
        ? this.serviceLocation.findServiceLocations(organizationId, externalIds)
        : Promise.resolve<Record<string, ExternalServiceLocation>>({}),
    ]);
    const stopById = new Map(stops.map((stop) => [stop.id, stop]));

    const requestAddressOf = (service: ScheduledService): string | null => {
      const externalId = requestExternalId(service);
      return externalId ? (locations[externalId]?.address ?? null) : null;
    };
    const stopAddressOf = (service: ScheduledService): string | null =>
      service.fixedRouteStopId
        ? (stopById.get(service.fixedRouteStopId)?.address ?? null)
        : null;

    const unresolvedClientIds = [
      ...new Set(
        services
          .filter(
            (service) =>
              service.clientId &&
              !requestAddressOf(service) &&
              !stopAddressOf(service),
          )
          .map((service) => service.clientId as string),
      ),
    ];
    const references =
      this.recurringDemand && unresolvedClientIds.length > 0
        ? await this.recurringDemand.findClientRecurringReferences(
            organizationId,
            unresolvedClientIds,
          )
        : {};

    for (const service of services) {
      result.set(
        service.id,
        pickServiceAddress({
          requestAddress: requestAddressOf(service),
          stopAddress: stopAddressOf(service),
          reference: service.clientId ? references[service.clientId] : null,
        }),
      );
    }
    return result;
  }
}
