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
  type ScheduledWasteRequestService,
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
import {
  EXCLUSIVE_DEMAND_PORT,
  type ExclusiveDemandPort,
} from '../../domain/ports/exclusive-demand.port';

export type DaySchedule = {
  date: string;
  services: ScheduledService[];
  exclusiveServices: ScheduledWasteRequestService[];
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
    @Inject(EXCLUSIVE_DEMAND_PORT)
    private readonly exclusiveDemand: ExclusiveDemandPort,
  ) {}

  async getSchedule(
    organizationId: string,
    dateParam: string,
  ): Promise<DaySchedule> {
    const date = this.parseDate(dateParam);
    await this.generateForDate(organizationId, date);
    const [services, exclusiveServices] = await Promise.all([
      this.scheduledServiceRepository.findByDate(organizationId, date),
      this.exclusiveDemand.findCommitmentsByDate(organizationId, date),
    ]);
    return { date: date.toISOString().slice(0, 10), services, exclusiveServices };
  }

  async getWeek(
    organizationId: string,
    weekStartParam: string,
  ): Promise<DaySchedule[]> {
    const start = this.parseDate(weekStartParam);
    const days: DaySchedule[] = [];

    for (let i = 0; i < 7; i++) {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + i);
      await this.generateForDate(organizationId, date);
      const [services, exclusiveServices] = await Promise.all([
        this.scheduledServiceRepository.findByDate(organizationId, date),
        this.exclusiveDemand.findCommitmentsByDate(organizationId, date),
      ]);
      days.push({
        date: date.toISOString().slice(0, 10),
        services,
        exclusiveServices,
      });
    }

    return days;
  }

  private async generateForDate(organizationId: string, date: Date) {
    const weekday = this.weekdayCodeFor(date);
    const routes = await this.fixedRouteRepository.findActiveByWeekday(
      organizationId,
      weekday,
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

    const date = this.parseDate(dto.date);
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

  private weekdayCodeFor(date: Date) {
    const jsDay = date.getUTCDay();
    const index = jsDay === 0 ? 6 : jsDay - 1;
    return WEEKDAY_CODES[index];
  }

  private parseDate(value: string): Date {
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('Invalid date');
    }
    return date;
  }
}
