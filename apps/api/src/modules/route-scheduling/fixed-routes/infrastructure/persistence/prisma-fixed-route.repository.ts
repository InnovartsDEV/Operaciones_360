import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  FixedRoute,
  FixedRouteStop,
} from '../../domain/entities/fixed-route.entity';
import {
  FixedRouteFilters,
  FixedRouteRepositoryPort,
  FixedRouteStopInput,
  FixedRouteToCreate,
  FixedRouteToUpdate,
} from '../../domain/ports/fixed-route.repository.port';

const STOPS_ORDER_BY = { orderBy: { order: 'asc' as const } };

@Injectable()
export class PrismaFixedRouteRepository implements FixedRouteRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: FixedRouteToCreate): Promise<FixedRoute> {
    return this.prisma.fixedRoute.create({
      data: {
        organizationId,
        vehicleId: dto.vehicleId,
        disposalSiteId: dto.disposalSiteId ?? null,
        name: dto.name ?? null,
        weekdays: dto.weekdays,
        stops: {
          create: dto.stops.map((stop, index) => ({
            clientId: stop.clientId,
            lat: stop.lat ?? null,
            lng: stop.lng ?? null,
            order: index,
          })),
        },
      },
      include: { stops: STOPS_ORDER_BY },
    });
  }

  findAll(
    organizationId: string,
    filters: FixedRouteFilters,
  ): Promise<FixedRoute[]> {
    return this.prisma.fixedRoute.findMany({
      where: {
        organizationId,
        deletedAt: null,
        vehicleId: filters.vehicleId,
        weekdays: filters.weekday ? { has: filters.weekday } : undefined,
      },
      include: { stops: STOPS_ORDER_BY },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<FixedRoute | null> {
    return this.prisma.fixedRoute.findUnique({
      where: { id, deletedAt: null },
      include: { stops: STOPS_ORDER_BY },
    });
  }

  findActiveByWeekday(
    organizationId: string,
    weekday: string,
  ): Promise<FixedRoute[]> {
    return this.prisma.fixedRoute.findMany({
      where: {
        organizationId,
        deletedAt: null,
        isActive: true,
        weekdays: { has: weekday },
      },
      include: { stops: STOPS_ORDER_BY },
    });
  }

  findStopById(stopId: string): Promise<FixedRouteStop | null> {
    return this.prisma.fixedRouteStop.findUnique({ where: { id: stopId } });
  }

  update(id: string, dto: FixedRouteToUpdate): Promise<FixedRoute> {
    return this.prisma.fixedRoute.update({
      where: { id },
      data: {
        vehicleId: dto.vehicleId,
        disposalSiteId: dto.disposalSiteId,
        name: dto.name,
        weekdays: dto.weekdays,
      },
      include: { stops: STOPS_ORDER_BY },
    });
  }

  async replaceStops(
    fixedRouteId: string,
    stops: FixedRouteStopInput[],
  ): Promise<FixedRoute> {
    const current = await this.prisma.fixedRouteStop.findMany({
      where: { fixedRouteId },
    });
    const currentByClientId = new Map(
      current.map((stop) => [stop.clientId, stop]),
    );
    const nextClientIds = new Set(stops.map((stop) => stop.clientId));

    const stopIdsToRemove = current
      .filter((stop) => !nextClientIds.has(stop.clientId))
      .map((stop) => stop.id);

    await this.prisma.$transaction([
      this.prisma.fixedRouteStop.deleteMany({
        where: { id: { in: stopIdsToRemove } },
      }),
      ...stops.map((stop, index) => {
        const existing = currentByClientId.get(stop.clientId);
        const data = {
          lat: stop.lat ?? null,
          lng: stop.lng ?? null,
          order: index,
        };
        return existing
          ? this.prisma.fixedRouteStop.update({
              where: { id: existing.id },
              data,
            })
          : this.prisma.fixedRouteStop.create({
              data: { fixedRouteId, clientId: stop.clientId, ...data },
            });
      }),
    ]);

    const fixedRoute = await this.findById(fixedRouteId);
    return fixedRoute!;
  }

  setActive(id: string, isActive: boolean): Promise<FixedRoute> {
    return this.prisma.fixedRoute.update({
      where: { id },
      data: { isActive },
      include: { stops: STOPS_ORDER_BY },
    });
  }

  remove(id: string): Promise<FixedRoute> {
    return this.prisma.fixedRoute.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: { stops: STOPS_ORDER_BY },
    });
  }
}
