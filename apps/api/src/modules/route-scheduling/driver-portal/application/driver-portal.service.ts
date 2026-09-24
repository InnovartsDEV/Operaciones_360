import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type {
  DriverHistoryPage,
  DriverDisposalSite,
  DriverHistoryQuery,
  DriverNotification,
  DriverProfile,
  DriverRouteDetail,
  DriverRouteSummary,
  DriverServiceDetail,
  DriverServiceItem,
  DriverSupportInfo,
} from '@repo/shared';
import { WEEKDAY_CODES, type WeekdayCode } from '@repo/shared';
import { parseBranding } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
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
  CLIENT_FINAL_DESTINATION_PORT,
  type ClientFinalDestinationPort,
} from '../../domain/ports/client-final-destination.port';
import { isNativeExternalRequestId } from '../../domain/external-request-id';
import {
  CLIENT_DIRECTORY_PORT,
  type ClientDirectoryPort,
} from '../../domain/ports/client-directory.port';
import {
  bogotaToday,
  computeDriverDailyKpis,
  type Coordinates,
} from '../domain/driver-kpis';

const DRIVER_NOTIFICATION_TEMPLATES = [
  'sendAssignmentNotice',
  'sendUrgentServiceCrewAlert',
  'sendUpcomingServiceReminder',
];
const MAX_NOTIFICATIONS = 50;

type ActiveDriver = {
  id: string;
  organizationId: string;
  name: string;
  email: string;
  phone: string | null;
};

type DriverContext = {
  driver: ActiveDriver;
  routes: FixedRoute[];
  scope: DriverServiceScope;
};

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function distinct<T>(values: T[]): T[] {
  return Array.from(new Set(values));
}

function weekdayCodeOf(date: Date): WeekdayCode {
  return WEEKDAY_CODES[(date.getUTCDay() + 6) % 7];
}

function routeRunsOnDate(
  route: FixedRoute,
  weekday: WeekdayCode,
  date: Date,
): boolean {
  if (!route.isActive) return false;
  if (!route.weekdays.includes(weekday)) return false;
  if (route.startDate && date.getTime() < route.startDate.getTime()) {
    return false;
  }
  if (route.endDate && date.getTime() > route.endDate.getTime()) {
    return false;
  }
  return true;
}

@Injectable()
export class DriverPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly routeScheduleService: RouteScheduleService,
    private readonly plannedRouteService: PlannedRouteService,
    @Inject(FIXED_ROUTE_REPOSITORY)
    private readonly fixedRouteRepository: FixedRouteRepositoryPort,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServiceRepository: ScheduledServiceRepositoryPort,
    @Optional()
    @Inject(CLIENT_DIRECTORY_PORT)
    private readonly clientDirectory?: ClientDirectoryPort,
    @Optional()
    @Inject(CLIENT_FINAL_DESTINATION_PORT)
    private readonly finalDestination?: ClientFinalDestinationPort,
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

    const [organization, zone, locations] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: driver.organizationId },
        select: { id: true, name: true, logo: true, metadata: true },
      }),
      route?.zoneId
        ? this.prisma.zone.findFirst({
            where: { id: route.zoneId, deletedAt: null },
            select: { id: true, name: true },
          })
        : Promise.resolve(null),
      this.completedLocations(
        driver.organizationId,
        services.filter((s) => s.status === 'EJECUTADO'),
      ),
    ]);

    const branding = parseBranding(organization?.metadata);

    return {
      driver: {
        id: driver.id,
        name: driver.name,
        email: driver.email,
        phone: driver.phone,
        role: 'Conductor',
      },
      organization: {
        id: driver.organizationId,
        name: organization?.name ?? '',
        logoUrl: organization?.logo ?? branding.logoUrl,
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
    const { candidates } = await this.plannedRouteService.locateServices(
      context.driver.organizationId,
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
    const weekday = weekdayCodeOf(today);

    const zoneIds = distinct(
      activeRoutes
        .map((r) => r.zoneId)
        .filter((id): id is string => id !== null),
    );
    const vehicleIds = distinct(activeRoutes.map((r) => r.vehicleId));
    const [zones, vehicles] = await Promise.all([
      this.prisma.zone.findMany({
        where: { id: { in: zoneIds } },
        select: { id: true, name: true },
      }),
      this.prisma.vehicle.findMany({
        where: { id: { in: vehicleIds } },
        select: { id: true, plate: true },
      }),
    ]);
    const zoneById = new Map(zones.map((z) => [z.id, z]));
    const vehicleById = new Map(vehicles.map((v) => [v.id, v]));

    return activeRoutes
      .map((route) => ({
        id: route.id,
        name: route.name,
        weekdays: route.weekdays,
        zone: route.zoneId ? (zoneById.get(route.zoneId) ?? null) : null,
        vehiclePlate: vehicleById.get(route.vehicleId)?.plate ?? null,
        stopCount: route.stops.length,
        runsToday: routeRunsOnDate(route, weekday, today),
      }))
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
    const [zone, vehicle, disposalSite, todayServices, located] =
      await Promise.all([
        route.zoneId
          ? this.prisma.zone.findFirst({
              where: { id: route.zoneId, deletedAt: null },
              select: { id: true, name: true },
            })
          : Promise.resolve(null),
        this.prisma.vehicle.findUnique({
          where: { id: route.vehicleId },
          select: { plate: true },
        }),
        route.disposalSiteId
          ? this.prisma.disposalSite.findFirst({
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
        this.scheduledServiceRepository.findForDriverOnDate(
          context.scope,
          today,
        ),
        this.plannedRouteService.locateRouteStops(
          context.driver.organizationId,
          route,
        ),
      ]);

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
          address: location?.address ?? null,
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
        };
      });

    return {
      id: route.id,
      name: route.name,
      weekdays: route.weekdays,
      zone,
      vehiclePlate: vehicle?.plate ?? null,
      disposalSite,
      stops,
    };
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
    const disposalSites = await this.resolveDisposalSites(
      driver.organizationId,
      service.externalRequestId,
      route?.disposalSiteId ?? null,
    );

    return {
      ...item,
      disposalSites,
      lat: candidate?.located?.lat ?? null,
      lng: candidate?.located?.lng ?? null,
      address:
        candidate?.located?.address ?? candidate?.provisionalAddress ?? null,
      fixedRouteId: service.fixedRouteId,
      fixedRouteName: route?.name ?? null,
    };
  }

  private async resolveDisposalSites(
    organizationId: string,
    externalRequestId: string | null,
    routeDisposalSiteId: string | null,
  ): Promise<DriverDisposalSite[]> {
    let siteIds: string[] = [];
    if (
      externalRequestId &&
      !isNativeExternalRequestId(externalRequestId) &&
      this.finalDestination
    ) {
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

    return this.prisma.disposalSite.findMany({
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

  async completeService(
    userId: string,
    serviceId: string,
  ): Promise<DriverServiceItem> {
    const { driver, scope } = await this.resolveContext(userId);
    const service = await this.findOwnService(driver, scope, serviceId);
    this.assertToday(service, 'completar');
    if (service.status !== 'PROGRAMADO' && service.status !== 'EN_RUTA') {
      throw new BadRequestException('El servicio ya no está pendiente.');
    }
    const updated = await this.scheduledServiceRepository.markCompletedByDriver(
      service.id,
      driver.id,
      new Date(),
    );
    if (!updated) {
      throw new BadRequestException('El servicio ya no está pendiente.');
    }
    const [item] = await this.toItems([updated]);
    return item;
  }

  async startService(
    userId: string,
    serviceId: string,
  ): Promise<DriverServiceItem> {
    const { driver, scope } = await this.resolveContext(userId);
    const service = await this.findOwnService(driver, scope, serviceId);
    this.assertToday(service, 'iniciar');
    if (service.status !== 'PROGRAMADO') {
      throw new BadRequestException(
        'Solo puedes iniciar servicios programados.',
      );
    }
    const todayServices =
      await this.scheduledServiceRepository.findForDriverOnDate(
        scope,
        bogotaToday(new Date()),
      );
    if (
      todayServices.some((s) => s.status === 'EN_RUTA' && s.id !== service.id)
    ) {
      throw new BadRequestException(
        'Ya tienes un servicio en ruta. Complétalo antes de iniciar otro.',
      );
    }
    const updated = await this.scheduledServiceRepository.markStartedByDriver(
      service.id,
      driver.id,
      new Date(),
    );
    if (!updated) {
      throw new BadRequestException(
        'Solo puedes iniciar servicios programados.',
      );
    }
    const [item] = await this.toItems([updated]);
    return item;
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
          scope.fixedRouteIds.includes(service.fixedRouteId)));
    if (!service || !inScope) {
      throw new NotFoundException('Servicio no encontrado.');
    }
    return service;
  }

  private assertToday(service: ScheduledService, action: string): void {
    if (toIsoDate(service.serviceDate) !== toIsoDate(bogotaToday(new Date()))) {
      throw new BadRequestException(
        `Solo puedes ${action} servicios programados para hoy.`,
      );
    }
  }

  private async resolveContext(userId: string): Promise<DriverContext> {
    const driver = await this.prisma.drivers.findFirst({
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
    return {
      driver,
      routes,
      scope: {
        organizationId: driver.organizationId,
        driverId: driver.id,
        fixedRouteIds: routes.map((r) => r.id),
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
        durationMinutes: s.durationMinutes,
        status: s.status,
        sourceType: s.sourceType,
        clientName: s.clientId ? (names[s.clientId] ?? null) : null,
        label: s.label,
        address: location?.address ?? null,
        lat: location?.lat ?? null,
        lng: location?.lng ?? null,
        startedAt: s.startedAt ? s.startedAt.toISOString() : null,
        completedAt: s.completedAt ? s.completedAt.toISOString() : null,
        executionResult: s.result?.executionResult ?? null,
      };
    });
  }
}
