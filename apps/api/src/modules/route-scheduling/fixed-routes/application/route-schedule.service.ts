import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  WEEKDAY_CODES,
  type ExcludeService,
  type ReassignVehicle,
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
import { VehiclesService } from '../../vehicles/application/vehicles.service';
import { AuditLogService } from '../../../audit/application/audit-log.service';

export type DaySchedule = {
  date: string;
  services: ScheduledService[];
};

@Injectable()
export class RouteScheduleService {
  constructor(
    @Inject(FIXED_ROUTE_REPOSITORY)
    private readonly fixedRouteRepository: FixedRouteRepositoryPort,
    @Inject(SCHEDULED_SERVICE_REPOSITORY)
    private readonly scheduledServiceRepository: ScheduledServiceRepositoryPort,
    @Inject(ROUTE_EXCLUSION_REPOSITORY)
    private readonly routeExclusionRepository: RouteExclusionRepositoryPort,
    private readonly vehiclesService: VehiclesService,
    private readonly auditLogService: AuditLogService,
  ) {}

  async getSchedule(
    organizationId: string,
    dateParam: string,
  ): Promise<DaySchedule> {
    const date = parseServiceDate(dateParam);
    await this.materializeForDate(organizationId, date);
    const services = await this.scheduledServiceRepository.findByDate(
      organizationId,
      date,
    );
    return { date: date.toISOString().slice(0, 10), services };
  }

  async getWeek(
    organizationId: string,
    weekStartParam: string,
  ): Promise<DaySchedule[]> {
    const start = parseServiceDate(weekStartParam);
    const days: DaySchedule[] = [];

    for (let i = 0; i < 7; i++) {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + i);
      await this.materializeForDate(organizationId, date);
      const services = await this.scheduledServiceRepository.findByDate(
        organizationId,
        date,
      );
      days.push({
        date: date.toISOString().slice(0, 10),
        services,
      });
    }

    return days;
  }

  async materializeForDate(organizationId: string, date: Date) {
    const weekday = this.weekdayCodeFor(date);
    const routes = await this.fixedRouteRepository.findActiveByWeekday(
      organizationId,
      weekday,
      date,
    );

    if (routes.length === 0) return;

    const excludedStopIds = new Set(
      await this.routeExclusionRepository.findExcludedStopIds(date),
    );

    for (const route of routes) {
      for (const stop of route.stops) {
        if (excludedStopIds.has(stop.id)) continue;

        await this.scheduledServiceRepository.upsert({
          organizationId,
          fixedRouteId: route.id,
          fixedRouteStopId: stop.id,
          vehicleId: route.vehicleId,
          clientId: stop.clientId,
          serviceDate: date,
        });
      }
    }
  }

  async excludeService(organizationId: string, dto: ExcludeService) {
    const stop = await this.fixedRouteRepository.findStopById(
      dto.fixedRouteStopId,
    );
    if (!stop) {
      throw new NotFoundException('Route stop not found');
    }

    const route = await this.fixedRouteRepository.findById(stop.fixedRouteId);
    if (!route || route.organizationId !== organizationId) {
      throw new NotFoundException('Route stop not found');
    }

    const date = parseServiceDate(dto.date);
    const alreadyExcluded =
      await this.routeExclusionRepository.existsForStopAndDate(
        dto.fixedRouteStopId,
        date,
      );
    if (alreadyExcluded) {
      throw new ConflictException(
        'This service is already excluded for the given date',
      );
    }

    const exclusion = await this.routeExclusionRepository.create({
      organizationId,
      fixedRouteStopId: dto.fixedRouteStopId,
      date,
      reason: dto.reason,
    });

    await this.scheduledServiceRepository.deleteByStopAndDate(
      dto.fixedRouteStopId,
      date,
    );

    return exclusion;
  }

  async reassignVehicle(
    organizationId: string,
    dto: ReassignVehicle,
    actorUserId: string,
  ): Promise<ScheduledService[]> {
    if (dto.fromVehicleId === dto.toVehicleId) {
      throw new BadRequestException(
        'El vehículo alterno debe ser distinto al vehículo con novedad.',
      );
    }

    await this.vehiclesService.findOne(dto.fromVehicleId, organizationId);
    await this.vehiclesService.findOne(dto.toVehicleId, organizationId);

    const date = parseServiceDate(dto.date);
    const services = await this.scheduledServiceRepository.reassignVehicle(
      organizationId,
      dto.fromVehicleId,
      dto.toVehicleId,
      date,
    );
    if (services.length === 0) {
      throw new BadRequestException(
        'No hay servicios programados para ese vehículo en esa fecha.',
      );
    }

    await this.auditLogService.record({
      action: 'scheduledService.vehicleReassigned',
      entityType: 'ScheduledService',
      entityId: null,
      organizationId,
      actorUserId,
      requestId: null,
      ipAddress: null,
      userAgent: null,
      metadata: {
        body: {
          fromVehicleId: dto.fromVehicleId,
          toVehicleId: dto.toVehicleId,
          reason: dto.reason,
          date: dto.date,
          serviceIds: services.map((s) => s.id),
        },
      },
    });

    return services;
  }

  private weekdayCodeFor(date: Date) {
    const jsDay = date.getUTCDay();
    const index = jsDay === 0 ? 6 : jsDay - 1;
    return WEEKDAY_CODES[index];
  }
}
