import {
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  ScheduleExpectedWaste,
  ScheduleServiceDetail,
  ScheduleServicesQuery,
  ScheduleWeekSummaryEntry,
} from '@repo/shared';
import type { ScheduledService } from '../domain/entities/scheduled-service.entity';
import {
  FIXED_ROUTE_REPOSITORY,
  type FixedRouteRepositoryPort,
} from '../domain/ports/fixed-route.repository.port';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type ScheduledServiceRepositoryPort,
} from '../domain/ports/scheduled-service.repository.port';
import {
  ROUTE_EXCLUSION_REPOSITORY,
  type RouteExclusionRepositoryPort,
} from '../domain/ports/route-exclusion.repository.port';
import { parseServiceDate } from '../domain/parse-service-date';
import { isNativeExternalRequestId } from '../../domain/external-request-id';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import {
  SERVICE_LOCATION_PORT,
  type ServiceLocationPort,
} from '../../domain/ports/service-location.port';
import {
  RECURRING_DEMAND_PORT,
  type RecurringDemandPort,
} from '../../domain/ports/recurring-demand.port';
import {
  SERVICE_WASTE_DETAIL_PORT,
  type ServiceWasteDetailPort,
} from '../../domain/ports/service-waste-detail.port';
import { VehiclesService } from '../../vehicles/application/vehicles.service';
import { DriversService } from '../../fleets/drivers/application/drivers.service';
import { VehicleAssignmentsService } from '../../fleets/vehicle-assignments/application/vehicle-assignments.service';
import type { VehicleAssignment } from '../../fleets/vehicle-assignments/domain/entities/vehicle-assignment.entity';
import { ZonesService } from '../../../parameters/zones/application/zones.service';
import { DisposalSitesService } from '../../../parameters/disposal-sites/application/disposal-sites.service';
import { RouteScheduleService } from './route-schedule.service';
import { ServiceAddressResolver } from './service-address.resolver';

const MATERIALIZE_TTL_MS = 30_000;
const MATERIALIZE_CHUNK_SIZE = 30;
const DAYS_IN_WEEK = 7;

export type ScheduleServiceRowResult = ScheduledService & {
  vehiclePlate: string | null;
  vehicleName: string | null;
  vehicleTypeId: string | null;
  driverDisplayName: string | null;
  fixedRouteName: string | null;
  address: string | null;
  rescheduledFrom: string | null;
};

export type ScheduleServicesPageResult = {
  items: ScheduleServiceRowResult[];
  total: number;
  previousVehicleId: string | null;
};

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function distinct<T>(values: (T | null | undefined)[]): T[] {
  return [
    ...new Set(
      values.filter(
        (value): value is T => value !== null && value !== undefined,
      ),
    ),
  ];
}

@Injectable()
export class ScheduleServicesService {
  private readonly materializedAt = new Map<string, number>();

  constructor(
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServices: ScheduledServiceRepositoryPort,
    @Inject(FIXED_ROUTE_REPOSITORY)
    private readonly fixedRoutes: FixedRouteRepositoryPort,
    @Inject(ROUTE_EXCLUSION_REPOSITORY)
    private readonly routeExclusions: RouteExclusionRepositoryPort,
    private readonly routeSchedule: RouteScheduleService,
    private readonly vehiclesService: VehiclesService,
    private readonly driversService: DriversService,
    private readonly vehicleAssignmentsService: VehicleAssignmentsService,
    private readonly zonesService: ZonesService,
    private readonly disposalSitesService: DisposalSitesService,
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory: ClientDirectoryPort,
    @Optional()
    @Inject(SERVICE_LOCATION_PORT)
    private readonly serviceLocation?: ServiceLocationPort,
    @Optional()
    @Inject(RECURRING_DEMAND_PORT)
    private readonly recurringDemand?: RecurringDemandPort,
    @Optional()
    @Inject(SERVICE_WASTE_DETAIL_PORT)
    private readonly wasteDetail?: ServiceWasteDetailPort,
    @Optional()
    private readonly addressResolver?: ServiceAddressResolver,
  ) {}

  async list(
    organizationId: string,
    query: ScheduleServicesQuery,
  ): Promise<ScheduleServicesPageResult> {
    const from = query.from;
    const to = query.end ?? query.from;
    const dates = this.datesInRange(from, to);
    await this.ensureMaterialized(organizationId, dates);
    const page = await this.scheduledServices.findPage(organizationId, {
      startDate: from,
      endDate: to,
      date: query.date,
      vehicleId: query.vehicleId,
      driverId: query.driverId,
      statuses: query.status,
      priorities: query.priority,
      source: query.source,
      search: query.search || undefined,
      overdue: query.overdue,
      limit: query.limit,
      offset: query.offset,
    });
    return {
      items: await this.toRows(organizationId, page.items),
      total: page.total,
      previousVehicleId: page.previousVehicleId,
    };
  }

  async summary(
    organizationId: string,
    startParam: string,
  ): Promise<ScheduleWeekSummaryEntry[]> {
    const start = parseServiceDate(startParam);
    return this.scheduledServices.summarizeRange(
      organizationId,
      startParam,
      isoDate(addDays(start, DAYS_IN_WEEK - 1)),
    );
  }

  async detail(
    organizationId: string,
    serviceId: string,
  ): Promise<ScheduleServiceDetail> {
    const service = await this.scheduledServices.findById(serviceId);
    if (!service || service.organizationId !== organizationId) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    const route = service.fixedRouteId
      ? await this.fixedRoutes.findById(service.fixedRouteId)
      : null;
    const stop = route?.stops.find(
      (candidate) => candidate.id === service.fixedRouteStopId,
    );

    const [
      zoneName,
      disposalSite,
      location,
      expectedWaste,
      addresses,
      rescheduledOrigins,
    ] = await Promise.all([
      route?.zoneId ? this.zoneName(organizationId, route.zoneId) : null,
      route?.disposalSiteId
        ? this.findDisposalSite(organizationId, route.disposalSiteId)
        : null,
      this.locate(organizationId, service),
      this.expectedWaste(organizationId, service),
      this.resolveAddresses(organizationId, [service]),
      this.findRescheduledOrigins([service]),
    ]);
    const rescheduledFrom = rescheduledOrigins.get(service.id);

    return {
      serviceId: service.id,
      address: addresses.get(service.id) ?? null,
      lat: location.lat ?? stop?.lat ?? null,
      lng: location.lng ?? stop?.lng ?? null,
      zoneName,
      disposalSiteName: disposalSite?.name ?? null,
      disposalSiteAddress: disposalSite?.address ?? null,
      disposalSiteLat: disposalSite?.lat ?? null,
      disposalSiteLng: disposalSite?.lng ?? null,
      fixedRouteName: route?.name ?? null,
      weekdays: route?.weekdays ?? [],
      expectedWaste,
      rescheduledFrom: rescheduledFrom ? isoDate(rescheduledFrom) : null,
    };
  }

  private findRescheduledOrigins(
    services: ScheduledService[],
  ): Promise<Map<string, Date>> {
    const ids = services
      .filter((service) => service.sourceType === 'FIXED_ROUTE')
      .map((service) => service.id);
    return ids.length > 0
      ? this.routeExclusions.findRescheduledOrigins(ids)
      : Promise.resolve(new Map<string, Date>());
  }

  private datesInRange(from: string, to: string): Date[] {
    const start = parseServiceDate(from);
    const end = parseServiceDate(to);
    const dates: Date[] = [];
    for (
      let date = start;
      date.getTime() <= end.getTime();
      date = addDays(date, 1)
    ) {
      dates.push(date);
    }
    return dates;
  }

  private async ensureMaterialized(
    organizationId: string,
    dates: Date[],
  ): Promise<void> {
    const pending = dates.filter(
      (date) => !this.isMaterialized(organizationId, date),
    );
    for (
      let index = 0;
      index < pending.length;
      index += MATERIALIZE_CHUNK_SIZE
    ) {
      const chunk = pending.slice(index, index + MATERIALIZE_CHUNK_SIZE);
      await Promise.all(
        chunk.map((date) =>
          this.routeSchedule.materializeForDate(organizationId, date),
        ),
      );
      for (const date of chunk) {
        this.materializedAt.set(
          this.materializationKey(organizationId, date),
          Date.now(),
        );
      }
    }
  }

  private isMaterialized(organizationId: string, date: Date): boolean {
    const last = this.materializedAt.get(
      this.materializationKey(organizationId, date),
    );
    return last !== undefined && Date.now() - last < MATERIALIZE_TTL_MS;
  }

  private materializationKey(organizationId: string, date: Date): string {
    return `${organizationId}:${isoDate(date)}`;
  }

  private async toRows(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<ScheduleServiceRowResult[]> {
    if (services.length === 0) return [];
    const routeIds = distinct(services.map((service) => service.fixedRouteId));
    const clientIds = distinct(services.map((service) => service.clientId));
    const needsAssignedDriver = services.some(
      (service) =>
        service.sourceType === 'AD_HOC' &&
        !service.driverId &&
        !service.driverName,
    );
    const [
      vehicles,
      drivers,
      assignments,
      routes,
      clientNames,
      addresses,
      rescheduledOrigins,
    ] = await Promise.all([
      this.vehiclesService.findAll(organizationId),
      this.driversService.findAll(organizationId),
      needsAssignedDriver
        ? this.vehicleAssignmentsService.findAll(organizationId)
        : Promise.resolve<VehicleAssignment[]>([]),
      routeIds.length > 0
        ? this.fixedRoutes.findByIds(routeIds)
        : Promise.resolve<
            Awaited<ReturnType<FixedRouteRepositoryPort['findByIds']>>
          >([]),
      clientIds.length > 0
        ? this.clientDirectory.findClientNames(clientIds)
        : ({} as Record<string, string>),
      this.resolveAddresses(organizationId, services),
      this.findRescheduledOrigins(services),
    ]);
    const vehicleById = new Map(
      vehicles.map((vehicle) => [vehicle.id, vehicle]),
    );
    const driverById = new Map(drivers.map((driver) => [driver.id, driver]));
    const routeById = new Map(routes.map((route) => [route.id, route]));
    const assignedNamesByVehicle = new Map<string, string[]>();
    for (const assignment of assignments) {
      const assignedDriver = driverById.get(assignment.driverId);
      if (!assignment.isActive || assignment.deletedAt || !assignedDriver) {
        continue;
      }
      const names = assignedNamesByVehicle.get(assignment.vehicleId) ?? [];
      names.push(assignedDriver.name);
      assignedNamesByVehicle.set(assignment.vehicleId, names);
    }

    return services.map((service) => {
      const vehicle = vehicleById.get(service.vehicleId);
      const driver = service.driverId
        ? driverById.get(service.driverId)
        : undefined;
      const assignedNames = assignedNamesByVehicle.get(service.vehicleId);
      const assignedName =
        assignedNames?.length === 1 ? assignedNames[0] : undefined;
      const clientName = service.clientId
        ? clientNames[service.clientId]
        : undefined;
      const origin = rescheduledOrigins.get(service.id);
      return {
        ...service,
        ...(clientName ? { clientName } : {}),
        vehiclePlate: vehicle?.plate ?? null,
        vehicleName: vehicle?.name ?? null,
        vehicleTypeId: vehicle?.vehicleTypeId ?? null,
        driverDisplayName:
          driver?.name ??
          service.driverName ??
          (service.sourceType === 'AD_HOC' && !service.driverId
            ? assignedName
            : undefined) ??
          null,
        fixedRouteName: service.fixedRouteId
          ? (routeById.get(service.fixedRouteId)?.name ?? null)
          : null,
        address: addresses.get(service.id) ?? null,
        rescheduledFrom: origin ? isoDate(origin) : null,
      };
    });
  }

  private resolveAddresses(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<Map<string, string | null>> {
    if (!this.addressResolver)
      return Promise.resolve(new Map<string, string | null>());
    return this.addressResolver.resolve(organizationId, services);
  }

  private async zoneName(
    organizationId: string,
    zoneId: string,
  ): Promise<string | null> {
    const zones = await this.zonesService.findAll(organizationId);
    return zones.find((zone) => zone.id === zoneId)?.name ?? null;
  }

  private async findDisposalSite(
    organizationId: string,
    siteId: string,
  ): Promise<{
    name: string;
    address: string | null;
    lat: number | null;
    lng: number | null;
  } | null> {
    const sites = await this.disposalSitesService.findAll(organizationId);
    const site = sites.find((candidate) => candidate.id === siteId);
    return site
      ? {
          name: site.name,
          address: site.address ?? null,
          lat: site.lat ?? null,
          lng: site.lng ?? null,
        }
      : null;
  }

  private async locate(
    organizationId: string,
    service: ScheduledService,
  ): Promise<{
    address: string | null;
    lat: number | null;
    lng: number | null;
  }> {
    const externalId = service.externalRequestId;
    if (
      externalId &&
      !isNativeExternalRequestId(externalId) &&
      this.serviceLocation
    ) {
      const locations = await this.serviceLocation.findServiceLocations(
        organizationId,
        [externalId],
      );
      const location = locations[externalId];
      if (location) {
        return {
          address: location.address,
          lat: location.lat,
          lng: location.lng,
        };
      }
    }
    if (service.clientId && this.recurringDemand) {
      const reference = await this.recurringDemand.findClientRecurringReference(
        organizationId,
        service.clientId,
      );
      if (reference) {
        return {
          address: reference.address,
          lat: reference.lat,
          lng: reference.lng,
        };
      }
    }
    return { address: null, lat: null, lng: null };
  }

  private async expectedWaste(
    organizationId: string,
    service: ScheduledService,
  ): Promise<ScheduleExpectedWaste[]> {
    const externalId = service.externalRequestId;
    if (
      !externalId ||
      isNativeExternalRequestId(externalId) ||
      !this.wasteDetail
    ) {
      return [];
    }
    return this.wasteDetail.findExpectedWaste(organizationId, externalId);
  }
}
