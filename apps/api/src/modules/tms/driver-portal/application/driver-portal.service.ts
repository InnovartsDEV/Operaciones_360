import { vehicleLabel } from '@repo/shared';
import { unlink } from 'fs/promises';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  COLLECTION_NOTIFICATION_PORT,
  type CollectionNotificationPort,
} from '../../domain/ports/collection-notification.port';
import { resolveOccurredAt } from '../domain/occurred-at';
import { CollectionEvidenceService } from '../../scheduled-services/application/collection-evidence.service';
import { getOrganizationSettings } from '../../../../lib/organization-settings';
import type {
  DriverAdvanceService,
  DriverHistoryPage,
  DriverDisposal,
  DriverDisposalCell,
  DriverDeliveryPoint,
  DriverDisposalSite,
  DriverDisposalTrip,
  DriverDisposalVehicle,
  DriverHistoryQuery,
  DriverMeasurementUnit,
  DriverNotification,
  DriverProfile,
  DriverRouteDeparture,
  DriverRouteDetail,
  DriverRouteSummary,
  DriverServiceCollection,
  DriverServiceDetail,
  DriverServiceItem,
  DriverSupportInfo,
  DriverVehicle,
  DriverWasteType,
  ScheduledServiceStatus,
  StartRoute,
  DriverConfirmUnload,
  DriverVehicleDepartureStatus,
  VehicleDepartureInput,
} from '@repo/shared';
import {
  DRIVER_COLLECTION_PHOTO_MAX_BYTES,
  DRIVER_COLLECTION_PHOTO_MAX_COUNT,
  DRIVER_COLLECTION_PHOTO_MIME_TYPES,
  DRIVER_COLLECTION_MAX_DISCHARGES,
  DRIVER_SIGNATURE_MIME_TYPE,
  DRIVER_FIXED_ROUTE_CONFIRM_MESSAGE,
  DRIVER_SERVICE_STALE_STATUS_MESSAGE,
  DEPARTURE_CHECKLIST_REQUIRED_MESSAGE,
  ORGANIZATION_MODULES,
  VEHICLE_DEPARTURE_ALREADY_REGISTERED_MESSAGE,
  VEHICLE_DEPARTURE_REQUIRED_MESSAGE,
  WASTE_REQUEST_CATALOG_CODES,
  businessTerms,
  departureChecklistError,
  driverCollectionInputSchema,
  isScheduledServiceCompleted,
  tripRequiresUnloadConfirmation,
} from '@repo/shared';
import { parseBranding } from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { FileStorageService } from '../../../../common/storage/file-storage.service';
import {
  FIXED_ROUTE_REPOSITORY,
  type FixedRouteRepositoryPort,
} from '../../fixed-routes/domain/ports/fixed-route.repository.port';
import {
  SCHEDULED_SERVICE_REPOSITORY,
  type DriverServiceScope,
  type ScheduledServiceRepositoryPort,
} from '../../fixed-routes/domain/ports/scheduled-service.repository.port';
import type { ScheduledService } from '../../fixed-routes/domain/entities/scheduled-service.entity';
import type { FixedRoute } from '../../fixed-routes/domain/entities/fixed-route.entity';
import { RouteScheduleService } from '../../fixed-routes/application/route-schedule.service';
import { PlannedRouteService } from '../../fixed-routes/application/planned-route.service';
import {
  SERVICE_LOCATION_PORT,
  type ServiceLocationPort,
} from '../../domain/ports/service-location.port';
import {
  SERVICE_COMPLETION_PORT,
  type ServiceCompletionPort,
} from '../../domain/ports/service-completion.port';
import {
  CLIENT_FINAL_DESTINATION_PORT,
  type ClientFinalDestinationPort,
} from '../../domain/ports/client-final-destination.port';
import {
  CLIENT_WASTE_TYPES_PORT,
  type ClientWasteTypesPort,
} from '../../domain/ports/client-waste-types.port';
import {
  findServiceWasteTypes,
  findWasteEligibilityError,
  plannedWasteTypeIdsOf,
} from '../../domain/waste-eligibility';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import { VehicleDocumentsService } from '../../vehicles/application/vehicle-documents.service';
import { DisposalTripsService } from '../../../yms/disposal-trips/application/disposal-trips.service';
import type { Vehicle } from '../../vehicles/domain/entities/vehicle.entity';
import {
  bogotaToday,
  computeDriverDailyKpis,
  type Coordinates,
} from '../domain/driver-kpis';
import {
  DRIVER_WITHOUT_VEHICLE_MESSAGE,
  ROUTE_ALREADY_STARTED_MESSAGE,
  departureBlockReason,
  resolveDriverVehicleRoute,
  routeRunsOnDate,
  servicesToConfirmOnDeparture,
} from '../domain/driver-routes';
import {
  ROUTE_DEPARTURE_REPOSITORY,
  RouteDepartureAlreadyExistsError,
  type RouteDeparture,
  type RouteDepartureRepositoryPort,
} from '../domain/ports/route-departure.repository.port';
import {
  VEHICLE_DEPARTURE_REPOSITORY,
  VehicleDepartureAlreadyExistsError,
  type VehicleDeparture,
  type VehicleDepartureRepositoryPort,
} from '../domain/ports/vehicle-departure.repository.port';
import {
  getEnabledModules,
  isModuleEnabled,
} from '../../../../lib/organization-modules';
import { moduleDisabledMessage } from '../../../../common/decorators/requires-module.decorator';

const DRIVER_NOTIFICATION_TEMPLATES = [
  'sendAssignmentNotice',
  'sendUrgentServiceCrewAlert',
  'sendUpcomingServiceReminder',
];
const MAX_NOTIFICATIONS = 50;
const ALLOWED_PHOTO_MIME_TYPES: readonly string[] =
  DRIVER_COLLECTION_PHOTO_MIME_TYPES;
const NEXT_STAGE: Partial<
  Record<ScheduledServiceStatus, ScheduledServiceStatus>
> = {
  PROGRAMADO: 'CONFIRMADO',
  CONFIRMADO: 'EN_RUTA',
  EN_RUTA: 'RECOLECTANDO',
};
const ACTIVE_STATUSES: ScheduledServiceStatus[] = ['EN_RUTA', 'RECOLECTANDO'];
const OPEN_STATUSES: ScheduledServiceStatus[] = [
  'PROGRAMADO',
  'CONFIRMADO',
  'EN_RUTA',
  'RECOLECTANDO',
];
const NO_DISPOSAL: DriverDisposal = { status: 'NONE' };
const DISPOSAL_TRIP_SELECT = {
  id: true,
  tripNumber: true,
  status: true,
  entryAt: true,
  exitAt: true,
  unloadedAt: true,
  netWeightMethod: true,
  vehicleId: true,
  entries: {
    select: {
      wasteTypeId: true,
      wasteProfile: {
        select: {
          disposalSiteId: true,
          disposalSite: { select: { requiresUnloadConfirmation: true } },
        },
      },
    },
  },
} as const;

type DisposalTripQueryRow = Omit<DisposalTripRow, 'entries'> & {
  entries: {
    wasteTypeId: string;
    wasteProfile: {
      disposalSiteId: string | null;
      disposalSite: { requiresUnloadConfirmation: boolean } | null;
    } | null;
  }[];
};

function flattenDisposalTripRow(row: DisposalTripQueryRow): DisposalTripRow {
  return {
    ...row,
    entries: row.entries.map((entry) => ({
      disposalSiteId: entry.wasteProfile?.disposalSiteId ?? null,
      wasteTypeId: entry.wasteTypeId,
      disposalSite: entry.wasteProfile?.disposalSite ?? null,
    })),
  };
}

type DisposalTripRow = {
  id: string;
  tripNumber: number;
  status: DriverDisposalTrip['status'];
  entryAt: Date | null;
  exitAt: Date | null;
  unloadedAt: Date | null;
  netWeightMethod: 'ENTRADA_SALIDA' | 'ENTRADA_TARA' | null;
  vehicleId: string;
  entries: {
    disposalSiteId: string | null;
    wasteTypeId: string;
    disposalSite: { requiresUnloadConfirmation: boolean } | null;
  }[];
};

function toDriverDisposalTrip(row: DisposalTripRow): DriverDisposalTrip {
  return {
    id: row.id,
    tripNumber: row.tripNumber,
    status: row.status,
    entryAt: row.entryAt ? row.entryAt.toISOString() : null,
    exitAt: row.exitAt ? row.exitAt.toISOString() : null,
    unloadedAt: row.unloadedAt ? row.unloadedAt.toISOString() : null,
    requiresExitWeighing: row.netWeightMethod !== 'ENTRADA_TARA',
    unloadConfirmationRequired: tripRequiresUnloadConfirmation(
      row.entries.map(
        (entry) => entry.disposalSite?.requiresUnloadConfirmation ?? null,
      ),
    ),
  };
}

function latestCompleted(services: ScheduledService[]): ScheduledService {
  return services.reduce((latest, service) =>
    (service.completedAt?.getTime() ?? 0) > (latest.completedAt?.getTime() ?? 0)
      ? service
      : latest,
  );
}

type ActiveDriver = {
  id: string;
  organizationId: string;
  name: string;
  email: string | null;
  phone: string | null;
};

type DriverContext = {
  driver: ActiveDriver;
  routes: FixedRoute[];
  assignedVehicleIds: string[];
  scope: DriverServiceScope;
};

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function distinct<T>(values: T[]): T[] {
  return Array.from(new Set(values));
}

function parseDischarges(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    throw new BadRequestException('Las descargas no tienen un formato válido.');
  }
}

function toDriverRouteDeparture(
  departure: RouteDeparture,
): DriverRouteDeparture {
  return {
    id: departure.id,
    fixedRouteId: departure.fixedRouteId,
    serviceDate: toIsoDate(departure.serviceDate),
    departedAt: departure.departedAt.toISOString(),
    lat: departure.lat,
    lng: departure.lng,
  };
}

@Injectable()
export class DriverPortalService {
  private readonly logger = new Logger(DriverPortalService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly routeScheduleService: RouteScheduleService,
    private readonly plannedRouteService: PlannedRouteService,
    @Inject(FIXED_ROUTE_REPOSITORY)
    private readonly fixedRouteRepository: FixedRouteRepositoryPort,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServiceRepository: ScheduledServiceRepositoryPort,
    private readonly fileStorage: FileStorageService,
    @Inject(ROUTE_DEPARTURE_REPOSITORY)
    private readonly routeDepartures: RouteDepartureRepositoryPort,
    @Inject(VEHICLE_DEPARTURE_REPOSITORY)
    private readonly vehicleDepartures: VehicleDepartureRepositoryPort,
    private readonly vehicleDocuments: VehicleDocumentsService,
    @Optional()
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory?: ClientDirectoryPort,
    @Optional()
    @Inject(CLIENT_FINAL_DESTINATION_PORT)
    private readonly finalDestination?: ClientFinalDestinationPort,
    @Optional()
    private readonly disposalTrips?: DisposalTripsService,
    @Optional()
    @Inject(CLIENT_WASTE_TYPES_PORT)
    private readonly clientWasteTypes?: ClientWasteTypesPort,
    @Optional()
    private readonly collectionEvidence?: CollectionEvidenceService,
    @Optional()
    @Inject(COLLECTION_NOTIFICATION_PORT)
    private readonly collectionNotification?: CollectionNotificationPort,
    @Optional()
    @Inject(SERVICE_LOCATION_PORT)
    private readonly serviceLocation?: ServiceLocationPort,
    @Optional()
    @Inject(SERVICE_COMPLETION_PORT)
    private readonly serviceCompletion?: ServiceCompletionPort,
  ) {}

  async getProfile(userId: string): Promise<DriverProfile> {
    const context = await this.resolveContext(userId);
    const { driver, routes } = context;
    const today = bogotaToday(new Date());
    const services = await this.servicesForDay(context, today);

    const routeIdToday = services.find((s) => s.fixedRouteId)?.fixedRouteId;
    const route =
      routes.find((r) => r.id === routeIdToday) ??
      routes.find((r) => r.isActive) ??
      null;

    const [organization, zone, locations, driverApp] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: driver.organizationId },
        select: { id: true, name: true, logo: true, metadata: true },
      }),
      route?.zoneId
        ? this.prisma.nodo.findFirst({
            where: {
              id: route.zoneId,
              categoria: 'ZONA',
              deletedAt: null,
            },
            select: { id: true, name: true },
          })
        : Promise.resolve(null),
      this.completedLocations(
        driver.organizationId,
        services.filter((s) => isScheduledServiceCompleted(s.status)),
      ),
      getOrganizationSettings(this.prisma, driver.organizationId, 'DRIVER_APP'),
    ]);

    const branding = parseBranding(organization?.metadata);
    const enabledModules = await getEnabledModules(
      this.prisma,
      driver.organizationId,
    );
    const modules = ORGANIZATION_MODULES.filter((module) =>
      enabledModules.has(module),
    );
    const wasteEnabled = enabledModules.has('WASTE');

    return {
      driver: {
        id: driver.id,
        name: driver.name,
        email: driver.email ?? '',
        phone: driver.phone,
        role: 'Conductor',
      },
      organization: {
        id: driver.organizationId,
        name: organization?.name ?? '',
        logoUrl: organization?.logo ?? branding.logoUrl,
        modules,
        wasteEnabled,
        driverApp,
        branding: {
          ...branding,
          logoUrl: organization?.logo ?? branding.logoUrl,
        },
      },
      route: route ? { id: route.id, name: route.name } : null,
      zone,
      kpis: computeDriverDailyKpis(toIsoDate(today), services, locations),
    };
  }

  async getTodayServices(userId: string): Promise<DriverServiceItem[]> {
    const context = await this.resolveContext(userId);
    const services = await this.servicesForDay(
      context,
      bogotaToday(new Date()),
    );
    return this.toLocatedItems(context.driver.organizationId, services);
  }

  async getUpcomingAdHocServices(userId: string): Promise<DriverServiceItem[]> {
    const context = await this.resolveContext(userId);
    const services =
      await this.scheduledServiceRepository.findDriverUpcomingAdHoc(
        context.scope,
        bogotaToday(new Date()),
      );
    return this.toLocatedItems(context.driver.organizationId, services);
  }

  private async toLocatedItems(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<DriverServiceItem[]> {
    const { candidates } = await this.plannedRouteService.locateServices(
      organizationId,
      services,
    );
    const locations = new Map(
      candidates.map((c) => [
        c.service.id,
        {
          lat: c.located?.lat ?? null,
          lng: c.located?.lng ?? null,
          address: c.located?.address ?? c.provisionalAddress ?? null,
        },
      ]),
    );
    return this.toItems(services, locations);
  }

  async getRoutes(userId: string): Promise<DriverRouteSummary[]> {
    const context = await this.resolveContext(userId);
    const activeRoutes = context.routes.filter((r) => r.isActive);
    const today = bogotaToday(new Date());

    const zoneIds = distinct(
      activeRoutes
        .map((r) => r.zoneId)
        .filter((id): id is string => id !== null),
    );
    const vehicleIds = distinct(activeRoutes.map((r) => r.vehicleId));
    const todayStopIds = activeRoutes
      .filter((route) => routeRunsOnDate(route, today))
      .flatMap((route) => route.stops.map((stop) => stop.id));
    const [zones, vehicles, departures, exclusions] = await Promise.all([
      this.prisma.nodo.findMany({
        where: {
          id: { in: zoneIds },
          categoria: 'ZONA',
        },
        select: { id: true, name: true },
      }),
      this.prisma.vehicle.findMany({
        where: { id: { in: vehicleIds } },
        select: { id: true, plate: true, internalCode: true },
      }),
      this.routeDepartures.findForRoutesOnDate(
        activeRoutes.map((r) => r.id),
        today,
      ),
      todayStopIds.length > 0
        ? this.prisma.routeException.findMany({
            where: { fixedRouteStopId: { in: todayStopIds }, date: today },
            select: { fixedRouteStopId: true },
          })
        : Promise.resolve([] as { fixedRouteStopId: string }[]),
    ]);
    const excludedStopIds = new Set(
      exclusions.map((exclusion) => exclusion.fixedRouteStopId),
    );
    const zoneById = new Map(zones.map((z) => [z.id, z]));
    const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
    const departedRouteIds = new Set(departures.map((d) => d.fixedRouteId));

    return activeRoutes
      .map((route) => {
        const scheduledToday = routeRunsOnDate(route, today);
        const rescheduledToday =
          scheduledToday &&
          route.stops.length > 0 &&
          route.stops.every((stop) => excludedStopIds.has(stop.id));
        return {
          id: route.id,
          name: route.name,
          weekdays: route.weekdays,
          zone: route.zoneId ? (zoneById.get(route.zoneId) ?? null) : null,
          vehiclePlate: (() => {
            const vehicle = vehicleById.get(route.vehicleId);
            return vehicle ? vehicleLabel(vehicle) : null;
          })(),
          stopCount: route.stops.length,
          runsToday: scheduledToday && !rescheduledToday,
          rescheduledToday,
          startedToday: departedRouteIds.has(route.id),
        };
      })
      .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
  }

  async getRouteDetail(
    userId: string,
    routeId: string,
  ): Promise<DriverRouteDetail> {
    const context = await this.resolveContext(userId);
    const route = context.routes.find((r) => r.id === routeId && r.isActive);
    if (!route) throw new NotFoundException('Ruta no encontrada.');

    const today = bogotaToday(new Date());
    await this.routeScheduleService.materializeForDate(
      context.driver.organizationId,
      today,
    );
    const [
      zone,
      vehicle,
      disposalSite,
      todayServices,
      located,
      departures,
      exclusions,
    ] = await Promise.all([
      route.zoneId
        ? this.prisma.nodo.findFirst({
            where: {
              id: route.zoneId,
              categoria: 'ZONA',
              deletedAt: null,
            },
            select: { id: true, name: true },
          })
        : Promise.resolve(null),
      this.prisma.vehicle.findUnique({
        where: { id: route.vehicleId },
        select: { plate: true, internalCode: true },
      }),
      route.disposalSiteId
        ? this.prisma.location.findFirst({
            where: { id: route.disposalSiteId, deletedAt: null },
            select: {
              id: true,
              name: true,
              address: true,
              schedule: true,
              lat: true,
              lng: true,
            },
          })
        : Promise.resolve(null),
      this.scheduledServiceRepository.findForDriverOnDate(context.scope, today),
      this.plannedRouteService.locateRouteStops(
        context.driver.organizationId,
        route,
      ),
      this.routeDepartures.findForRoutesOnDate([route.id], today),
      this.prisma.routeException.findMany({
        where: {
          fixedRouteStopId: { in: route.stops.map((stop) => stop.id) },
          date: today,
        },
        select: {
          fixedRouteStopId: true,
          reason: true,
          rescheduledService: { select: { serviceDate: true } },
        },
      }),
    ]);

    const exclusionByStopId = new Map(
      exclusions.map((exclusion) => [
        exclusion.fixedRouteStopId,
        {
          rescheduledTo: exclusion.rescheduledService
            ? toIsoDate(exclusion.rescheduledService.serviceDate)
            : null,
          reason: exclusion.reason,
        },
      ]),
    );

    const [vehicleDeparture] =
      await this.vehicleDepartures.findForVehiclesOnDate(
        [route.vehicleId],
        today,
      );

    const todayByStopId = new Map(
      todayServices
        .filter((s) => s.fixedRouteId === route.id && s.fixedRouteStopId)
        .map((s) => [s.fixedRouteStopId as string, s]),
    );

    const stops = route.stops
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((stop) => {
        const location = located.locations.get(stop.id);
        const todayService = todayByStopId.get(stop.id);
        return {
          id: stop.id,
          order: stop.order,
          clientId: stop.clientId,
          clientName: located.clientNames.get(stop.clientId) ?? null,
          address: located.addresses.get(stop.id) ?? location?.address ?? null,
          lat: location?.lat ?? null,
          lng: location?.lng ?? null,
          locationSource:
            location?.locationSource === 'client_estimate'
              ? ('client_estimate' as const)
              : location
                ? ('stop' as const)
                : null,
          todayStatus: todayService?.status ?? null,
          todayScheduledServiceId: todayService?.id ?? null,
          todayCompletedAt: todayService?.completedAt
            ? todayService.completedAt.toISOString()
            : null,
          todayExclusion: todayService
            ? null
            : (exclusionByStopId.get(stop.id) ?? null),
        };
      });

    return {
      id: route.id,
      name: route.name,
      weekdays: route.weekdays,
      zone,
      vehiclePlate: vehicle ? vehicleLabel(vehicle) : null,
      disposalSite,
      stops,
      crew: route.crew.map((member) => ({
        id: member.id,
        name: member.name,
        role: member.role,
      })),
      departure: departures[0] ? toDriverRouteDeparture(departures[0]) : null,
      vehicleDeparture: vehicleDeparture
        ? {
            departedAt: vehicleDeparture.departedAt.toISOString(),
            source: vehicleDeparture.source,
          }
        : null,
    };
  }

  async startRoute(
    userId: string,
    routeId: string,
    input: StartRoute,
  ): Promise<DriverRouteDeparture> {
    const context = await this.resolveContext(userId);
    const { driver } = context;
    const route = context.routes.find((r) => r.id === routeId && r.isActive);
    if (!route) throw new NotFoundException('Ruta no encontrada.');

    const occurredAt = this.occurredAt(input.occurredAt);
    const today = bogotaToday(occurredAt);
    const existing = await this.routeDepartures.findForRoutesOnDate(
      [route.id],
      today,
    );
    const blockReason = departureBlockReason(route, today, existing.length > 0);
    if (blockReason) throw new BadRequestException(blockReason);
    const [vehicleDeparture] =
      await this.vehicleDepartures.findForVehiclesOnDate(
        [route.vehicleId],
        today,
      );
    const checklist = input.checklist ?? vehicleDeparture?.checklist;
    if (!checklist) {
      throw new BadRequestException(DEPARTURE_CHECKLIST_REQUIRED_MESSAGE);
    }
    if (input.checklist) {
      const driverApp = await getOrganizationSettings(
        this.prisma,
        driver.organizationId,
        'DRIVER_APP',
      );
      const error = departureChecklistError(
        input.checklist,
        driverApp.checklist,
      );
      if (error) throw new BadRequestException(error);
    }

    const services = await this.servicesForDay(context, today);
    try {
      const departure = await this.routeDepartures.startRoute({
        organizationId: driver.organizationId,
        fixedRouteId: route.id,
        vehicleId: route.vehicleId,
        driverId: driver.id,
        serviceDate: today,
        departedAt: occurredAt,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
        crew: route.crew.map((member) => ({
          id: member.id,
          name: member.name,
          documentNumber: member.documentNumber,
          role: member.role,
        })),
        checklist: { ...checklist },
        registerVehicleDeparture: !vehicleDeparture,
        serviceIdsToConfirm: servicesToConfirmOnDeparture(
          services,
          route.id,
        ).map((s) => s.id),
      });
      return toDriverRouteDeparture(departure);
    } catch (error) {
      if (error instanceof RouteDepartureAlreadyExistsError) {
        throw new BadRequestException(ROUTE_ALREADY_STARTED_MESSAGE);
      }
      throw error;
    }
  }

  async getVehicleDepartures(
    userId: string,
  ): Promise<DriverVehicleDepartureStatus[]> {
    const context = await this.resolveContext(userId);
    const today = bogotaToday(new Date());
    const services = await this.servicesForDay(context, today);
    const vehicleIds = distinct([
      ...services.map((service) => service.vehicleId),
      ...context.routes
        .filter((route) => routeRunsOnDate(route, today))
        .map((route) => route.vehicleId),
    ]).filter((id) => context.scope.vehicleIds.includes(id));
    return this.departureStatuses(context, vehicleIds, today);
  }

  async registerVehicleDeparture(
    userId: string,
    vehicleId: string,
    input: VehicleDepartureInput,
  ): Promise<DriverVehicleDepartureStatus> {
    const context = await this.resolveContext(userId);
    if (!context.scope.vehicleIds.includes(vehicleId)) {
      throw new NotFoundException('Vehículo no encontrado.');
    }
    const occurredAt = this.occurredAt(input.occurredAt);
    const today = bogotaToday(occurredAt);
    const driverApp = await getOrganizationSettings(
      this.prisma,
      context.driver.organizationId,
      'DRIVER_APP',
    );
    const checklistError = departureChecklistError(
      input.checklist,
      driverApp.checklist,
    );
    if (checklistError) throw new BadRequestException(checklistError);
    try {
      await this.vehicleDepartures.create({
        organizationId: context.driver.organizationId,
        vehicleId,
        driverId: context.driver.id,
        serviceDate: today,
        departedAt: occurredAt,
        lat: input.lat ?? null,
        lng: input.lng ?? null,
        checklist: { ...input.checklist },
        source: 'VEHICULO',
      });
    } catch (error) {
      if (error instanceof VehicleDepartureAlreadyExistsError) {
        throw new ConflictException(
          VEHICLE_DEPARTURE_ALREADY_REGISTERED_MESSAGE,
        );
      }
      throw error;
    }
    const [status] = await this.departureStatuses(context, [vehicleId], today);
    return status;
  }

  private async departureStatuses(
    context: DriverContext,
    vehicleIds: string[],
    today: Date,
  ): Promise<DriverVehicleDepartureStatus[]> {
    if (vehicleIds.length === 0) return [];
    const [vehicles, departures] = await Promise.all([
      this.prisma.vehicle.findMany({
        where: {
          id: { in: vehicleIds },
          organizationId: context.driver.organizationId,
        },
        select: { id: true, plate: true, internalCode: true, name: true },
      }),
      this.vehicleDepartures.findForVehiclesOnDate(vehicleIds, today),
    ]);
    const departureByVehicle = new Map<string, VehicleDeparture>(
      departures.map((departure) => [departure.vehicleId, departure]),
    );
    return vehicles
      .map((vehicle) => {
        const departure = departureByVehicle.get(vehicle.id);
        return {
          vehicleId: vehicle.id,
          plate: vehicleLabel(vehicle),
          name: vehicle.name,
          departure: departure
            ? {
                departedAt: departure.departedAt.toISOString(),
                source: departure.source,
                checklist: departure.checklist,
              }
            : null,
        };
      })
      .sort((a, b) => a.plate.localeCompare(b.plate));
  }

  async getVehicle(userId: string): Promise<DriverVehicle> {
    const context = await this.resolveContext(userId);
    const vehicle = await this.resolveDriverVehicle(context);
    return this.vehicleDocuments.toDriverVehicle(vehicle);
  }

  async uploadVehicleDocument(
    userId: string,
    type: string,
    file: Express.Multer.File | undefined,
    expiresAt: unknown,
  ): Promise<DriverVehicle> {
    let context: DriverContext;
    let vehicle: Vehicle;
    try {
      context = await this.resolveContext(userId);
      vehicle = await this.resolveDriverVehicle(context);
    } catch (error) {
      if (file?.path) await unlink(file.path).catch(() => undefined);
      throw error;
    }
    const updated = await this.vehicleDocuments.upload({
      vehicleId: vehicle.id,
      organizationId: context.driver.organizationId,
      type,
      file,
      expiresAt,
      uploadedBy: 'DRIVER',
      userId,
    });
    return this.vehicleDocuments.toDriverVehicle(updated);
  }

  async getVehicleDocumentFile(
    userId: string,
    type: string,
  ): Promise<{ absolutePath: string; mimeType: string; fileName: string }> {
    const context = await this.resolveContext(userId);
    const vehicle = await this.resolveDriverVehicle(context);
    return this.vehicleDocuments.fileOf(vehicle, type);
  }

  private async resolveDriverVehicle(context: DriverContext): Promise<Vehicle> {
    const today = bogotaToday(new Date());
    const activeRoutes = context.routes.filter((r) => r.isActive);
    const todayRoute = activeRoutes.find((r) => routeRunsOnDate(r, today));
    const vehicleId =
      todayRoute?.vehicleId ??
      context.assignedVehicleIds[0] ??
      resolveDriverVehicleRoute(context.routes, today)?.vehicleId;
    if (!vehicleId) throw new NotFoundException(DRIVER_WITHOUT_VEHICLE_MESSAGE);
    try {
      return await this.vehicleDocuments.findOwned(
        vehicleId,
        context.driver.organizationId,
      );
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new NotFoundException(DRIVER_WITHOUT_VEHICLE_MESSAGE);
      }
      throw error;
    }
  }

  async getServiceDetail(
    userId: string,
    serviceId: string,
  ): Promise<DriverServiceDetail> {
    const { driver, scope } = await this.resolveContext(userId);
    const service = await this.findOwnService(driver, scope, serviceId);

    const [[item], { candidates }] = await Promise.all([
      this.toItems([service]),
      this.plannedRouteService.locateServices(driver.organizationId, [service]),
    ]);
    const candidate = candidates[0];
    const route = service.fixedRouteId
      ? await this.fixedRouteRepository.findById(service.fixedRouteId)
      : null;
    const [disposalSites, delivery] = await Promise.all([
      this.resolveDisposalSites(
        driver.organizationId,
        service.externalRequestId,
        route?.disposalSiteId ?? null,
      ),
      this.resolveDelivery(driver.organizationId, service.externalRequestId),
    ]);

    const [parameterNames, entryAt, vehicleDepartures] = await Promise.all([
      this.parameterNames(
        driver.organizationId,
        (service.result?.discharges ?? []).flatMap((d) =>
          d.measurementUnitId
            ? [d.wasteTypeId, d.measurementUnitId]
            : [d.wasteTypeId],
        ),
      ),
      this.scaleEntryAt(service),
      this.vehicleDepartures.findForVehiclesOnDate(
        [service.vehicleId],
        bogotaToday(new Date()),
      ),
    ]);

    return {
      ...item,
      vehicleDeparted: vehicleDepartures.length > 0,
      collection: this.toCollection(service, parameterNames),
      disposalSites,
      delivery,
      lat: candidate?.located?.lat ?? null,
      lng: candidate?.located?.lng ?? null,
      address:
        candidate?.located?.address ?? candidate?.provisionalAddress ?? null,
      fixedRouteId: service.fixedRouteId,
      fixedRouteName: route?.name ?? null,
      entryAt: entryAt ? entryAt.toISOString() : null,
    };
  }

  private async scaleEntryAt(service: ScheduledService): Promise<Date | null> {
    if (service.status !== 'EJECUTADO') return null;
    const entry = await this.prisma.weighingEntry.findFirst({
      where: {
        organizationId: service.organizationId,
        scheduledServiceId: service.id,
      },
      select: { trip: { select: { entryAt: true } } },
    });
    return entry?.trip.entryAt ?? null;
  }

  async getDisposal(userId: string): Promise<DriverDisposal> {
    const context = await this.resolveContext(userId);
    const organizationId = context.driver.organizationId;
    if (!(await isModuleEnabled(this.prisma, organizationId, 'WEIGHING'))) {
      throw new ForbiddenException(moduleDisabledMessage('WEIGHING'));
    }
    const today = bogotaToday(new Date());
    const [todayServices, earlierServices] = await Promise.all([
      this.servicesForDay(context, today),
      this.scheduledServiceRepository.findForDriverAwaitingDisposal(
        context.scope,
        today,
      ),
    ]);
    if (todayServices.some((s) => OPEN_STATUSES.includes(s.status))) {
      return NO_DISPOSAL;
    }
    const services = [...earlierServices, ...todayServices];

    const pending = services.filter((s) => s.status === 'PENDIENTE_INGRESO');
    if (pending.length > 0) {
      const vehicleId = latestCompleted(pending).vehicleId;
      const [vehicle, trip, sites] = await Promise.all([
        this.findDisposalVehicle(organizationId, vehicleId),
        this.prisma.weighing
          .findFirst({
            where: { organizationId, vehicleId, status: 'PENDIENTE_INGRESO' },
            orderBy: { createdAt: 'desc' },
            select: DISPOSAL_TRIP_SELECT,
          })
          .then((row) => (row ? flattenDisposalTripRow(row) : null)),
        this.candidateDisposalSites(context, pending),
      ]);
      return {
        status: 'GO_TO_DISPOSAL',
        sites,
        cells: [],
        vehicle,
        trip: trip ? toDriverDisposalTrip(trip) : null,
        pendingServiceCount: pending.length,
      };
    }

    const executedIds = services
      .filter((s) => s.status === 'EJECUTADO')
      .map((s) => s.id);
    if (executedIds.length === 0) return NO_DISPOSAL;
    const trip = await this.prisma.weighing
      .findFirst({
        where: {
          organizationId,
          status: { in: ['EN_PLANTA', 'FINALIZADO'] },
          entries: { some: { scheduledServiceId: { in: executedIds } } },
        },
        orderBy: [{ entryAt: 'desc' }, { createdAt: 'desc' }],
        select: DISPOSAL_TRIP_SELECT,
      })
      .then((row) => (row ? flattenDisposalTripRow(row) : null));
    if (!trip || trip.status === 'PENDIENTE_INGRESO') return NO_DISPOSAL;
    const tripSiteIds = distinct(
      trip.entries.flatMap((entry) =>
        entry.disposalSiteId ? [entry.disposalSiteId] : [],
      ),
    );
    const [vehicle, sites] = await Promise.all([
      this.findDisposalVehicle(organizationId, trip.vehicleId),
      this.findDisposalSites(organizationId, tripSiteIds),
    ]);
    const cells =
      trip.status === 'EN_PLANTA'
        ? await this.buildDisposalCells(organizationId, sites, trip.entries)
        : [];
    return {
      status: trip.status,
      sites,
      cells,
      vehicle,
      trip: toDriverDisposalTrip(trip),
      pendingServiceCount: 0,
    };
  }

  async confirmUnload(
    userId: string,
    tripId: string,
    input: DriverConfirmUnload,
  ): Promise<DriverDisposal> {
    const { driver, scope } = await this.resolveContext(userId);
    if (
      !(await isModuleEnabled(this.prisma, driver.organizationId, 'WEIGHING'))
    ) {
      throw new ForbiddenException(moduleDisabledMessage('WEIGHING'));
    }
    const disposalTrips = this.disposalTrips;
    const trip = disposalTrips
      ? await disposalTrips.findTripById(driver.organizationId, tripId)
      : null;
    if (!disposalTrips || !trip || !scope.vehicleIds.includes(trip.vehicleId)) {
      throw new NotFoundException('Viaje no encontrado.');
    }
    if (trip.status !== 'EN_PLANTA') {
      throw new ConflictException(
        'Solo puedes confirmar la descarga de un viaje en planta.',
      );
    }
    await disposalTrips.confirmUnload({
      trip,
      source: 'CONDUCTOR',
      driverId: driver.id,
      memberId: null,
      actorUserId: userId,
      lat: input.lat ?? null,
      lng: input.lng ?? null,
      unloadedAt: this.occurredAt(input.occurredAt),
    });
    return this.getDisposal(userId);
  }

  private async buildDisposalCells(
    organizationId: string,
    sites: DriverDisposalSite[],
    entries: DisposalTripRow['entries'],
  ): Promise<DriverDisposalCell[]> {
    if (sites.length === 0) return [];
    const names = await this.parameterNames(
      organizationId,
      entries.map((entry) => entry.wasteTypeId),
    );
    return sites.map((site) => {
      const wasteTypes = distinct(
        entries
          .filter((entry) => entry.disposalSiteId === site.id)
          .map((entry) => entry.wasteTypeId),
      )
        .flatMap((id) => {
          const name = names.get(id);
          return name ? [{ id, name }] : [];
        })
        .sort((a, b) => a.name.localeCompare(b.name));
      return { ...site, wasteTypes };
    });
  }

  private async findDisposalVehicle(
    organizationId: string,
    vehicleId: string,
  ): Promise<DriverDisposalVehicle | null> {
    const vehicle = await this.prisma.vehicle.findFirst({
      where: { id: vehicleId, organizationId },
      select: { id: true, plate: true, internalCode: true, name: true },
    });
    return vehicle
      ? { id: vehicle.id, plate: vehicleLabel(vehicle), name: vehicle.name }
      : null;
  }

  private async candidateDisposalSites(
    context: DriverContext,
    services: ScheduledService[],
  ): Promise<DriverDisposalSite[]> {
    const routeSiteIds = new Map(
      context.routes.map((route) => [route.id, route.disposalSiteId]),
    );
    const perService = await Promise.all(
      services.map(async (service) => {
        let routeSiteId: string | null = null;
        if (service.fixedRouteId) {
          routeSiteId = routeSiteIds.has(service.fixedRouteId)
            ? (routeSiteIds.get(service.fixedRouteId) ?? null)
            : ((await this.fixedRouteRepository.findById(service.fixedRouteId))
                ?.disposalSiteId ?? null);
        }
        return this.resolveDisposalSites(
          context.driver.organizationId,
          service.externalRequestId,
          routeSiteId,
        );
      }),
    );
    const byId = new Map<string, DriverDisposalSite>();
    for (const site of perService.flat()) byId.set(site.id, site);
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  private findDisposalSites(
    organizationId: string,
    siteIds: string[],
  ): Promise<DriverDisposalSite[]> {
    return this.prisma.location.findMany({
      where: { id: { in: siteIds }, organizationId, deletedAt: null },
      select: {
        id: true,
        name: true,
        address: true,
        schedule: true,
        lat: true,
        lng: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  private async resolveDelivery(
    organizationId: string,
    externalRequestId: string | null,
  ): Promise<DriverDeliveryPoint | null> {
    if (!externalRequestId || !this.serviceLocation) return null;
    const locations = await this.serviceLocation.findServiceLocations(
      organizationId,
      [externalRequestId],
    );
    return locations[externalRequestId]?.delivery ?? null;
  }

  private async resolveDisposalSites(
    organizationId: string,
    externalRequestId: string | null,
    routeDisposalSiteId: string | null,
  ): Promise<DriverDisposalSite[]> {
    let siteIds: string[] = [];
    if (externalRequestId && this.finalDestination) {
      const byRequest = await this.finalDestination.findRequestDisposalSiteIds(
        organizationId,
        [externalRequestId],
      );
      siteIds = byRequest[externalRequestId] ?? [];
    }
    if (siteIds.length === 0 && routeDisposalSiteId) {
      siteIds = [routeDisposalSiteId];
    }
    if (siteIds.length === 0) return [];

    return this.findDisposalSites(organizationId, siteIds);
  }

  async getHistory(
    userId: string,
    query: DriverHistoryQuery,
  ): Promise<DriverHistoryPage> {
    const context = await this.resolveContext(userId);
    const tomorrow = bogotaToday(new Date());
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const { items, total } =
      await this.scheduledServiceRepository.findDriverHistory(
        context.scope,
        tomorrow,
        (query.page - 1) * query.pageSize,
        query.pageSize,
      );
    return {
      items: await this.toItems(items),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  async getNotifications(userId: string): Promise<DriverNotification[]> {
    const { driver } = await this.resolveContext(userId);
    const rows = await this.prisma.emailLog.findMany({
      where: {
        to: { has: driver.email },
        template: { in: DRIVER_NOTIFICATION_TEMPLATES },
        OR: [
          { organizationId: driver.organizationId },
          { organizationId: null },
        ],
      },
      orderBy: { queuedAt: 'desc' },
      take: MAX_NOTIFICATIONS,
      select: {
        id: true,
        subject: true,
        template: true,
        status: true,
        queuedAt: true,
        sentAt: true,
      },
    });
    return rows.map((row) => ({
      id: row.id,
      subject: row.subject,
      template: row.template,
      status: row.status,
      date: (row.sentAt ?? row.queuedAt).toISOString(),
    }));
  }

  async getSupport(userId: string): Promise<DriverSupportInfo> {
    const { driver } = await this.resolveContext(userId);
    const [organization, admins] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: driver.organizationId },
        select: { name: true },
      }),
      this.prisma.member.findMany({
        where: {
          organizationId: driver.organizationId,
          role: { contains: 'admin' },
        },
        select: {
          role: true,
          user: { select: { name: true, email: true, role: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const contacts = admins
      .filter((m) => m.role.split(',').includes('admin'))
      .filter((m) => !(m.user.role ?? '').split(',').includes('superadmin'))
      .map((m) => ({ name: m.user.name, email: m.user.email }));
    return { organizationName: organization?.name ?? '', contacts };
  }

  async advanceService(
    userId: string,
    serviceId: string,
    input: DriverAdvanceService,
  ): Promise<DriverServiceItem> {
    const { driver, scope } = await this.resolveContext(userId);
    const service = await this.findOwnService(driver, scope, serviceId);
    const occurredAt = this.occurredAt(input.occurredAt);
    this.assertToday(service, 'avanzar', occurredAt);
    if (service.status !== input.from) {
      throw new BadRequestException(DRIVER_SERVICE_STALE_STATUS_MESSAGE);
    }
    if (input.from === 'PROGRAMADO' && service.sourceType === 'FIXED_ROUTE') {
      await this.assertRouteDeparted(service);
    }
    const next = NEXT_STAGE[input.from];
    if (!next) {
      throw new BadRequestException(
        'El servicio no puede avanzar desde su estado actual.',
      );
    }
    if (next === 'EN_RUTA') {
      const [vehicleDeparture] =
        await this.vehicleDepartures.findForVehiclesOnDate(
          [service.vehicleId],
          bogotaToday(occurredAt),
        );
      if (!vehicleDeparture) {
        throw new BadRequestException(VEHICLE_DEPARTURE_REQUIRED_MESSAGE);
      }
      const todayServices =
        await this.scheduledServiceRepository.findForDriverOnDate(
          scope,
          bogotaToday(occurredAt),
        );
      if (
        todayServices.some(
          (s) => ACTIVE_STATUSES.includes(s.status) && s.id !== service.id,
        )
      ) {
        throw new BadRequestException(
          'Ya tienes un servicio en curso. Complétalo antes de iniciar otro.',
        );
      }
    }
    const updated = await this.scheduledServiceRepository.advanceStatus(
      service.id,
      input.from,
      next,
      occurredAt,
      driver.id,
      scope.vehicleIds,
    );
    if (!updated) {
      throw new BadRequestException(
        'El servicio no puede avanzar desde su estado actual.',
      );
    }
    const [item] = await this.toItems([updated]);
    return item;
  }

  async recordCollection(
    userId: string,
    serviceId: string,
    input: {
      manifestNumber?: unknown;
      discharges?: unknown;
      receivedByName?: unknown;
      receivedByDocument?: unknown;
      occurredAt?: unknown;
    },
    photos: Express.Multer.File[] | undefined,
    signatureFile?: Express.Multer.File,
  ): Promise<DriverServiceDetail> {
    const files = photos ?? [];
    const uploadedFiles = signatureFile ? [...files, signatureFile] : files;
    let organizationId: string;
    let weighing = true;
    let usedSignature: Express.Multer.File | null = null;
    try {
      const { driver, scope } = await this.resolveContext(userId);
      organizationId = driver.organizationId;
      const [wasteEnabled, driverApp] = await Promise.all([
        isModuleEnabled(this.prisma, organizationId, 'WASTE'),
        getOrganizationSettings(this.prisma, organizationId, 'DRIVER_APP'),
      ]);
      const terms = businessTerms(wasteEnabled);
      const service = await this.findOwnService(driver, scope, serviceId);
      const occurredAt = this.occurredAt(input.occurredAt);
      this.assertToday(
        service,
        wasteEnabled ? 'registrar la recolección de' : 'registrar',
        occurredAt,
      );
      if (service.status !== 'RECOLECTANDO') {
        throw new BadRequestException(
          wasteEnabled
            ? 'Solo puedes registrar la recolección de un servicio en recolección.'
            : 'Solo puedes registrar el servicio cuando está en servicio.',
        );
      }
      const rawDischarges =
        driverApp.items === 'hidden'
          ? []
          : (parseDischarges(input.discharges) ?? []);
      if (
        Array.isArray(rawDischarges) &&
        rawDischarges.length > DRIVER_COLLECTION_MAX_DISCHARGES
      ) {
        throw new BadRequestException(
          `Puedes registrar como máximo ${DRIVER_COLLECTION_MAX_DISCHARGES} ${terms.itemTypes}.`,
        );
      }
      const proof = driverApp.proofOfDelivery;
      const parsed = driverCollectionInputSchema.safeParse({
        manifestNumber:
          driverApp.document.mode === 'hidden'
            ? undefined
            : input.manifestNumber,
        discharges: rawDischarges,
        receivedByName: proof.enabled ? input.receivedByName : undefined,
        receivedByDocument:
          proof.enabled && proof.document !== 'hidden'
            ? input.receivedByDocument
            : undefined,
      });
      if (!parsed.success) {
        throw new BadRequestException(parsed.error.issues[0].message);
      }
      let manifestNumber: string | null = null;
      if (driverApp.document.mode !== 'hidden') {
        const value = (parsed.data.manifestNumber ?? '').trim();
        if (!value && driverApp.document.mode === 'required') {
          throw new BadRequestException(
            `El campo "${driverApp.document.label}" es obligatorio.`,
          );
        }
        manifestNumber = value || null;
      }
      let discharges = parsed.data.discharges;
      if (driverApp.items === 'hidden') discharges = [];
      if (driverApp.items === 'required' && discharges.length === 0) {
        throw new BadRequestException(
          `Debes registrar al menos un ${terms.item}.`,
        );
      }
      if (files.length < driverApp.photos.min) {
        const message =
          driverApp.photos.min === 1
            ? wasteEnabled
              ? 'Debes adjuntar al menos una evidencia de la recolección.'
              : 'Debes adjuntar al menos una evidencia del servicio.'
            : `Debes adjuntar al menos ${driverApp.photos.min} evidencias${
                wasteEnabled ? ' de la recolección.' : ' del servicio.'
              }`;
        throw new BadRequestException(message);
      }
      if (files.length > DRIVER_COLLECTION_PHOTO_MAX_COUNT) {
        throw new BadRequestException(
          `Puedes adjuntar como máximo ${DRIVER_COLLECTION_PHOTO_MAX_COUNT} evidencias.`,
        );
      }
      if (
        files.some((file) => !ALLOWED_PHOTO_MIME_TYPES.includes(file.mimetype))
      ) {
        throw new BadRequestException(
          'Las evidencias deben ser imágenes JPG, PNG o WebP.',
        );
      }
      let receivedByName: string | null = null;
      let receivedByDocument: string | null = null;
      if (proof.enabled) {
        const name = (parsed.data.receivedByName ?? '').trim();
        if (proof.name === 'required' && !name) {
          throw new BadRequestException(
            'El nombre de quien recibe es obligatorio.',
          );
        }
        receivedByName = name || null;
        if (proof.document !== 'hidden') {
          const document = (parsed.data.receivedByDocument ?? '').trim();
          if (proof.document === 'required' && !document) {
            throw new BadRequestException(
              'El documento de quien recibe es obligatorio.',
            );
          }
          receivedByDocument = document || null;
        }
        if (proof.signature === 'required' && !signatureFile) {
          throw new BadRequestException('La firma es obligatoria.');
        }
        if (proof.signature !== 'hidden' && signatureFile) {
          if (signatureFile.mimetype !== DRIVER_SIGNATURE_MIME_TYPE) {
            throw new BadRequestException('La firma debe ser una imagen PNG.');
          }
          if (signatureFile.size > DRIVER_COLLECTION_PHOTO_MAX_BYTES) {
            throw new BadRequestException(
              'La firma supera el tamaño máximo permitido.',
            );
          }
          usedSignature = signatureFile;
        }
      }
      await this.assertValidWasteTypes(
        driver.organizationId,
        discharges.map((d) => d.wasteTypeId),
        terms,
      );
      if (wasteEnabled) {
        await this.assertClientWasteTypes(
          driver.organizationId,
          service,
          discharges.map((d) => d.wasteTypeId),
        );
      }
      await this.assertValidMeasurementUnits(
        driver.organizationId,
        discharges.map((d) => d.measurementUnitId),
      );
      weighing = await isModuleEnabled(
        this.prisma,
        driver.organizationId,
        'WEIGHING',
      );
      const updated = await this.scheduledServiceRepository.completeWithResult({
        id: service.id,
        organizationId: driver.organizationId,
        driverId: driver.id,
        userId,
        status: weighing ? 'PENDIENTE_INGRESO' : 'EJECUTADO',
        completedAt: occurredAt,
        manifestNumber,
        receivedByName,
        receivedByDocument,
        signature: usedSignature
          ? {
              storagePath: usedSignature.filename,
              mimeType: usedSignature.mimetype,
            }
          : null,
        photos: files.map((file) => ({
          storagePath: file.filename,
          mimeType: file.mimetype,
        })),
        discharges,
      });
      if (!updated) {
        throw new BadRequestException(
          wasteEnabled
            ? 'El servicio ya no está en recolección.'
            : 'El servicio ya no está en servicio.',
        );
      }
      if (signatureFile && signatureFile !== usedSignature) {
        await unlink(signatureFile.path).catch(() => undefined);
      }
      if (weighing) {
        await this.disposalTrips?.ensureOpenTripSafely(
          driver.organizationId,
          service.vehicleId,
        );
      }
    } catch (error) {
      await Promise.all(
        uploadedFiles
          .filter((file) => !!file.path)
          .map((file) => unlink(file.path).catch(() => undefined)),
      );
      throw error;
    }
    await this.notifyCollectionRecorded(organizationId, serviceId);
    if (!weighing) {
      await this.notifyServiceCompleted(organizationId, serviceId);
    }
    return this.getServiceDetail(userId, serviceId);
  }

  private async notifyServiceCompleted(
    organizationId: string,
    serviceId: string,
  ): Promise<void> {
    if (!this.serviceCompletion) return;
    try {
      await this.serviceCompletion.onServicesCompleted({
        organizationId,
        serviceIds: [serviceId],
        tripId: null,
        ticketNumber: null,
        reason: 'REGISTRO_CONDUCTOR',
      });
    } catch (error) {
      this.logger.error(
        `No se pudo notificar la finalización del servicio ${serviceId}`,
        error,
      );
    }
  }

  private async notifyCollectionRecorded(
    organizationId: string,
    serviceId: string,
  ): Promise<void> {
    if (!this.collectionNotification || !this.collectionEvidence) return;
    try {
      const claimed = await this.prisma.tripStop.updateMany({
        where: {
          id: serviceId,
          organizationId,
          clientId: { not: null },
          collectionNotifiedAt: null,
          status: { in: ['PENDIENTE_INGRESO', 'EJECUTADO'] },
        },
        data: { collectionNotifiedAt: new Date() },
      });
      if (claimed.count === 0) return;
      const [service] = await this.scheduledServiceRepository.findByIds(
        organizationId,
        [serviceId],
      );
      if (!service?.clientId || !service.result) return;
      const [evidence] = await this.collectionEvidence.findForServices(
        organizationId,
        [serviceId],
      );
      const collection = evidence?.collection;
      const wasteEnabled = await isModuleEnabled(
        this.prisma,
        organizationId,
        'WASTE',
      );
      const settings = await getOrganizationSettings(
        this.prisma,
        organizationId,
        'DRIVER_APP',
      );
      await this.collectionNotification.notifyCollectionRecorded({
        organizationId,
        clientId: service.clientId,
        scheduledServiceId: service.id,
        serviceNumber: service.serviceNumber,
        fixedRouteId: service.fixedRouteId,
        recordedAt: service.result.recordedAt,
        manifestNumber: service.result.manifestNumber,
        documentLabel:
          settings.document.mode === 'hidden' ? null : settings.document.label,
        wasteEnabled,
        discharges: (collection?.discharges ?? []).map((discharge) => ({
          wasteTypeName: discharge.wasteTypeName,
          disposalCellName: discharge.disposalCellName,
          quantity: discharge.quantity,
          unitName: discharge.measurementUnitName,
        })),
      });
    } catch (error) {
      this.logger.error(
        `No se pudo notificar al cliente la recolección del servicio ${serviceId}`,
        error,
      );
    }
  }

  async getCollectionPhoto(
    userId: string,
    serviceId: string,
    photoId: string,
  ): Promise<{ absolutePath: string; mimeType: string }> {
    const { driver, scope } = await this.resolveContext(userId);
    const service = await this.findOwnService(driver, scope, serviceId);
    const result = service.result;
    const photo =
      result?.photos.find((item) => item.id === photoId) ??
      (result?.signature?.id === photoId ? result.signature : undefined);
    if (!photo) {
      throw new NotFoundException('Evidencia no encontrada.');
    }
    return {
      absolutePath: this.fileStorage.resolvePath(photo.storagePath),
      mimeType: photo.mimeType,
    };
  }

  async getWasteTypes(userId: string): Promise<DriverWasteType[]> {
    const { driver } = await this.resolveContext(userId);
    return this.findOrganizationWasteTypes(driver.organizationId);
  }

  async getServiceWasteTypes(
    userId: string,
    serviceId: string,
  ): Promise<DriverWasteType[]> {
    const { driver, scope } = await this.resolveContext(userId);
    const service = await this.findOwnService(driver, scope, serviceId);
    const wasteEnabled = await isModuleEnabled(
      this.prisma,
      driver.organizationId,
      'WASTE',
    );
    if (!wasteEnabled || !service.clientId || !this.clientWasteTypes) {
      return this.findOrganizationWasteTypes(driver.organizationId);
    }
    return findServiceWasteTypes(
      this.clientWasteTypes,
      driver.organizationId,
      service.clientId,
      service.serviceDate.toISOString().slice(0, 10),
      plannedWasteTypeIdsOf(service),
    );
  }

  private async assertClientWasteTypes(
    organizationId: string,
    service: {
      clientId: string | null;
      serviceDate: Date;
      sourceType: string;
      wasteTypes?: { id: string }[];
    },
    wasteTypeIds: string[],
  ): Promise<void> {
    if (!service.clientId || !this.clientWasteTypes) return;
    const error = await findWasteEligibilityError(
      this.clientWasteTypes,
      organizationId,
      service.clientId,
      service.serviceDate.toISOString().slice(0, 10),
      wasteTypeIds,
      plannedWasteTypeIdsOf(service),
    );
    if (error) throw new BadRequestException(error);
  }

  async getMeasurementUnits(userId: string): Promise<DriverMeasurementUnit[]> {
    const { driver } = await this.resolveContext(userId);
    return this.findCatalogParameters(
      driver.organizationId,
      WASTE_REQUEST_CATALOG_CODES.measurementUnit,
    );
  }

  private findCatalogParameters(
    organizationId: string,
    parameterTypeCode: string,
  ): Promise<DriverMeasurementUnit[]> {
    return this.prisma.parameter.findMany({
      where: {
        organizationId,
        active: true,
        deletedAt: null,
        parameterType: {
          code: parameterTypeCode,
          deletedAt: null,
        },
      },
      select: { id: true, code: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  private async findOrganizationWasteTypes(
    organizationId: string,
  ): Promise<DriverWasteType[]> {
    return this.prisma.itemType.findMany({
      where: { organizationId, active: true, deletedAt: null },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  private async assertValidMeasurementUnits(
    organizationId: string,
    measurementUnitIds: string[],
  ): Promise<void> {
    const valid = new Set(
      (
        await this.findCatalogParameters(
          organizationId,
          WASTE_REQUEST_CATALOG_CODES.measurementUnit,
        )
      ).map((unit) => unit.id),
    );
    if (measurementUnitIds.some((id) => !valid.has(id))) {
      throw new BadRequestException(
        'Una o más unidades de medida no son válidas para tu organización.',
      );
    }
  }

  private async assertValidWasteTypes(
    organizationId: string,
    wasteTypeIds: string[],
    terms: ReturnType<typeof businessTerms>,
  ): Promise<void> {
    if (new Set(wasteTypeIds).size !== wasteTypeIds.length) {
      throw new BadRequestException(
        terms.wasteEnabled
          ? 'No puedes registrar el mismo tipo de residuo más de una vez.'
          : 'No puedes registrar el mismo producto más de una vez.',
      );
    }
    const valid = new Set(
      (await this.findOrganizationWasteTypes(organizationId)).map((w) => w.id),
    );
    if (wasteTypeIds.some((id) => !valid.has(id))) {
      throw new BadRequestException(
        terms.wasteEnabled
          ? 'Uno o más tipos de residuo no son válidos para tu organización.'
          : 'Uno o más productos no son válidos para tu organización.',
      );
    }
  }

  private async parameterNames(
    organizationId: string,
    ids: string[],
  ): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const uniqueIds = [...new Set(ids)];
    const [parameters, wasteTypes] = await Promise.all([
      this.prisma.parameter.findMany({
        where: { organizationId, id: { in: uniqueIds } },
        select: { id: true, name: true },
      }),
      this.prisma.itemType.findMany({
        where: { organizationId, id: { in: uniqueIds } },
        select: { id: true, name: true },
      }),
    ]);
    return new Map(
      [...parameters, ...wasteTypes].map((row) => [row.id, row.name]),
    );
  }

  private toCollection(
    service: ScheduledService,
    names: Map<string, string>,
  ): DriverServiceCollection | null {
    const result = service.result;
    if (!result) return null;
    return {
      manifestNumber: result.manifestNumber,
      receivedByName: result.receivedByName,
      receivedByDocument: result.receivedByDocument,
      signature: result.signature
        ? { id: result.signature.id, mimeType: result.signature.mimeType }
        : null,
      photos: result.photos.map((photo) => ({
        id: photo.id,
        mimeType: photo.mimeType,
      })),
      discharges: result.discharges.map((d) => ({
        wasteTypeId: d.wasteTypeId,
        wasteTypeName: names.get(d.wasteTypeId) ?? '',
        quantity: d.quantity,
        measurementUnitId: d.measurementUnitId,
        measurementUnitName: d.measurementUnitId
          ? (names.get(d.measurementUnitId) ?? null)
          : null,
      })),
    };
  }

  private async findOwnService(
    driver: ActiveDriver,
    scope: DriverServiceScope,
    serviceId: string,
  ): Promise<ScheduledService> {
    const service = await this.scheduledServiceRepository.findById(serviceId);
    const inScope =
      !!service &&
      service.organizationId === driver.organizationId &&
      (service.driverId === driver.id ||
        (service.driverId === null &&
          !!service.fixedRouteId &&
          scope.fixedRouteIds.includes(service.fixedRouteId)) ||
        scope.vehicleIds.includes(service.vehicleId));
    if (!service || !inScope) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    return service;
  }

  private async assertRouteDeparted(service: ScheduledService): Promise<void> {
    const departures = service.fixedRouteId
      ? await this.routeDepartures.findForRoutesOnDate(
          [service.fixedRouteId],
          service.serviceDate,
        )
      : [];
    if (departures.length === 0) {
      throw new BadRequestException(DRIVER_FIXED_ROUTE_CONFIRM_MESSAGE);
    }
  }

  private occurredAt(value: unknown): Date {
    const result = resolveOccurredAt(value, new Date());
    if ('error' in result) throw new BadRequestException(result.error);
    return result.at;
  }

  private assertToday(
    service: ScheduledService,
    action: string,
    at: Date,
  ): void {
    if (toIsoDate(service.serviceDate) !== toIsoDate(bogotaToday(at))) {
      throw new BadRequestException(
        `Solo puedes ${action} servicios programados para hoy.`,
      );
    }
  }

  private async resolveContext(userId: string): Promise<DriverContext> {
    const driver = await this.prisma.driver.findFirst({
      where: { userId, isActive: true, deletedAt: null },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        organizationId: true,
        name: true,
        email: true,
        phone: true,
      },
    });
    if (!driver) {
      throw new ForbiddenException(
        'Tu acceso como conductor no está activo. Contacta a tu coordinador.',
      );
    }
    const routes = await this.fixedRouteRepository.findAll(
      driver.organizationId,
      { driverId: driver.id },
    );
    const assignments = await this.prisma.vehicleAssignment.findMany({
      where: {
        organizationId: driver.organizationId,
        driverId: driver.id,
        isActive: true,
        deletedAt: null,
      },
      orderBy: { createdAt: 'desc' },
      select: { vehicleId: true },
    });
    const assignedVehicleIds = distinct(assignments.map((a) => a.vehicleId));
    const vehicleIds = distinct([
      ...assignedVehicleIds,
      ...routes.map((r) => r.vehicleId),
    ]);
    return {
      driver,
      routes,
      assignedVehicleIds,
      scope: {
        organizationId: driver.organizationId,
        driverId: driver.id,
        fixedRouteIds: routes.map((r) => r.id),
        vehicleIds,
      },
    };
  }

  private async servicesForDay(
    context: DriverContext,
    date: Date,
  ): Promise<ScheduledService[]> {
    await this.routeScheduleService.materializeForDate(
      context.driver.organizationId,
      date,
    );
    return this.scheduledServiceRepository.findForDriverOnDate(
      context.scope,
      date,
    );
  }

  private async completedLocations(
    organizationId: string,
    services: ScheduledService[],
  ): Promise<Map<string, Coordinates>> {
    if (services.length === 0) return new Map();
    const { candidates } = await this.plannedRouteService.locateServices(
      organizationId,
      services,
    );
    const locations = new Map<string, Coordinates>();
    for (const candidate of candidates) {
      if (!candidate.located) continue;
      locations.set(candidate.service.id, {
        lat: candidate.located.lat,
        lng: candidate.located.lng,
      });
    }
    return locations;
  }

  private async toItems(
    services: ScheduledService[],
    locations?: Map<
      string,
      { lat: number | null; lng: number | null; address: string | null }
    >,
  ): Promise<DriverServiceItem[]> {
    const clientIds = [
      ...new Set(
        services
          .map((s) => s.clientId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const names =
      this.clientDirectory && clientIds.length > 0
        ? await this.clientDirectory.findClientNames(clientIds)
        : {};
    return services.map((s) => {
      const location = locations?.get(s.id);
      return {
        id: s.id,
        serviceNumber: s.serviceNumber,
        serviceDate: toIsoDate(s.serviceDate),
        pickupTime: s.pickupTime,
        status: s.status,
        sourceType: s.sourceType,
        origin: s.externalRequestId ? ('WASTE_REQUEST' as const) : s.sourceType,
        kind:
          s.kind === 'DELIVERY' ? ('DELIVERY' as const) : ('PICKUP' as const),
        clientName: s.clientId ? (names[s.clientId] ?? null) : null,
        label: s.label,
        address: location?.address ?? null,
        lat: location?.lat ?? null,
        lng: location?.lng ?? null,
        confirmedAt: s.confirmedAt ? s.confirmedAt.toISOString() : null,
        startedAt: s.startedAt ? s.startedAt.toISOString() : null,
        arrivedAt: s.arrivedAt ? s.arrivedAt.toISOString() : null,
        completedAt: s.completedAt ? s.completedAt.toISOString() : null,
        executionResult: s.result?.executionResult ?? null,
        wasteTypes: s.wasteTypes.map((t) => ({ id: t.id, name: t.name })),
      };
    });
  }
}
