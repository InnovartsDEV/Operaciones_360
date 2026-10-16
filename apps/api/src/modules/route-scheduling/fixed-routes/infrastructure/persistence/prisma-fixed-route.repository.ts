import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  FixedRoute,
  FixedRouteStop,
} from '../../domain/entities/fixed-route.entity';
import {
  CrewMemberInput,
  FixedRouteFilters,
  FixedRouteRepositoryPort,
  FixedRouteStopInput,
  FixedRouteToCreate,
  FixedRouteToUpdate,
} from '../../domain/ports/fixed-route.repository.port';

const STOPS_ORDER_BY = { orderBy: { order: 'asc' as const } };
const CREW_ORDER_BY = { orderBy: { createdAt: 'asc' as const } };
const FULL_INCLUDE = { stops: STOPS_ORDER_BY, crew: CREW_ORDER_BY };

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  return value === null ? null : new Date(`${value}T00:00:00.000Z`);
}

@Injectable()
export class PrismaFixedRouteRepository implements FixedRouteRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: FixedRouteToCreate): Promise<FixedRoute> {
    return this.prisma.fixedRoute.create({
      data: {
        organizationId,
        vehicleId: dto.vehicleId,
        driverId: dto.driverId,
        disposalSiteId: dto.disposalSiteId ?? null,
        zoneId: dto.zoneId ?? null,
        name: dto.name ?? null,
        weekdays: dto.weekdays,
        startDate: toDate(dto.startDate) ?? null,
        endDate: toDate(dto.endDate) ?? null,
        stops: {
          create: dto.stops.map((stop, index) => ({
            clientId: stop.clientId,
            lat: stop.lat ?? null,
            lng: stop.lng ?? null,
            address: stop.address ?? null,
            order: index,
          })),
        },
        crew: {
          create: dto.crew.map((member) => ({
            name: member.name,
            documentNumber: member.documentNumber,
            role: member.role ?? null,
            email: member.email ?? null,
          })),
        },
      },
      include: FULL_INCLUDE,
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
        driverId: filters.driverId,
      },
      include: FULL_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<FixedRoute | null> {
    return this.prisma.fixedRoute.findUnique({
      where: { id, deletedAt: null },
      include: FULL_INCLUDE,
    });
  }

  findActiveByWeekday(
    organizationId: string,
    weekday: string,
    date: Date,
  ): Promise<FixedRoute[]> {
    return this.prisma.fixedRoute.findMany({
      where: {
        organizationId,
        deletedAt: null,
        isActive: true,
        weekdays: { has: weekday },
        AND: [
          { OR: [{ startDate: null }, { startDate: { lte: date } }] },
          { OR: [{ endDate: null }, { endDate: { gte: date } }] },
        ],
      },
      include: FULL_INCLUDE,
    });
  }

  findStopById(stopId: string): Promise<FixedRouteStop | null> {
    return this.prisma.fixedRouteStop.findUnique({ where: { id: stopId } });
  }

  findStopsByIds(stopIds: string[]): Promise<FixedRouteStop[]> {
    if (stopIds.length === 0) return Promise.resolve([]);
    return this.prisma.fixedRouteStop.findMany({
      where: { id: { in: stopIds } },
    });
  }

  findByIds(routeIds: string[]): Promise<FixedRoute[]> {
    if (routeIds.length === 0) return Promise.resolve([]);
    return this.prisma.fixedRoute.findMany({
      where: { id: { in: routeIds }, deletedAt: null },
      include: FULL_INCLUDE,
    });
  }

  update(id: string, dto: FixedRouteToUpdate): Promise<FixedRoute> {
    return this.prisma.fixedRoute.update({
      where: { id },
      data: {
        vehicleId: dto.vehicleId,
        driverId: dto.driverId,
        disposalSiteId: dto.disposalSiteId,
        zoneId: dto.zoneId,
        name: dto.name,
        weekdays: dto.weekdays,
        startDate: toDate(dto.startDate),
        endDate: toDate(dto.endDate),
      },
      include: FULL_INCLUDE,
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
          address: stop.address ?? null,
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

  async replaceCrew(
    fixedRouteId: string,
    crew: CrewMemberInput[],
  ): Promise<FixedRoute> {
    await this.prisma.$transaction([
      this.prisma.fixedRouteCrewMember.deleteMany({
        where: { fixedRouteId },
      }),
      this.prisma.fixedRouteCrewMember.createMany({
        data: crew.map((member) => ({
          fixedRouteId,
          name: member.name,
          documentNumber: member.documentNumber,
          role: member.role ?? null,
          email: member.email ?? null,
        })),
      }),
    ]);

    const fixedRoute = await this.findById(fixedRouteId);
    return fixedRoute!;
  }

  setActive(id: string, isActive: boolean): Promise<FixedRoute> {
    return this.prisma.fixedRoute.update({
      where: { id },
      data: { isActive },
      include: FULL_INCLUDE,
    });
  }

  remove(id: string): Promise<FixedRoute> {
    return this.prisma.fixedRoute.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: FULL_INCLUDE,
    });
  }
}
