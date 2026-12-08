import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { bogotaTodayDate } from '../../../../../common/date/bogota-date';
import { searchCondition } from '../../../../../common/sql/search-sql';
import {
  FixedRoute,
  FixedRouteStop,
} from '../../domain/entities/fixed-route.entity';
import {
  CrewMemberInput,
  FixedRouteFilters,
  FixedRouteRepositoryPort,
  FixedRouteStopHasHistoryError,
  FixedRouteStopInput,
  FixedRouteToCreate,
  FixedRouteToUpdate,
} from '../../domain/ports/fixed-route.repository.port';
import { fixedRouteActiveOnWhere } from './fixed-route-active.where';

const WASTE_TYPES_INCLUDE = {
  wasteTypes: {
    orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }],
  },
};
const STOPS_INCLUDE = {
  orderBy: { order: 'asc' as const },
  include: WASTE_TYPES_INCLUDE,
};
const CREW_ORDER_BY = { orderBy: { createdAt: 'asc' as const } };
const FULL_INCLUDE = { stops: STOPS_INCLUDE, crew: CREW_ORDER_BY };
const FOREIGN_KEY_ERROR_CODES = ['P2003', 'P2039'];
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PrismaStopRow = Prisma.RouteTemplateStopGetPayload<{
  include: typeof WASTE_TYPES_INCLUDE;
}>;
type PrismaRouteRow = Prisma.RouteTemplateGetPayload<{
  include: typeof FULL_INCLUDE;
}>;

function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  return value === null ? null : new Date(`${value}T00:00:00.000Z`);
}

function withoutLocation<T extends { locationId: string | null }>(
  fields: T,
): Omit<T, 'locationId'> {
  const copy: Partial<T> = { ...fields };
  delete copy.locationId;
  return copy as Omit<T, 'locationId'>;
}

function toStop(
  row: PrismaStopRow,
  names: Map<string, string>,
): FixedRouteStop {
  const { wasteTypes, ...fields } = row;
  const stop = withoutLocation(fields);
  return {
    ...stop,
    wasteTypes: wasteTypes.flatMap((item) => {
      const name = names.get(item.wasteTypeId);
      return name === undefined
        ? []
        : [
            {
              id: item.wasteTypeId,
              name,
              declaredQuantity:
                item.declaredQuantity === null
                  ? null
                  : Number(item.declaredQuantity),
              measurementUnitId: item.measurementUnitId,
            },
          ];
    }),
  };
}

@Injectable()
export class PrismaFixedRouteRepository implements FixedRouteRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  private async loadWasteTypeNames(
    stops: PrismaStopRow[],
  ): Promise<Map<string, string>> {
    const ids = new Set<string>();
    for (const stop of stops) {
      for (const item of stop.wasteTypes) {
        if (UUID_PATTERN.test(item.wasteTypeId)) ids.add(item.wasteTypeId);
      }
    }
    if (ids.size === 0) return new Map();
    const parameters = await this.prisma.itemType.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, name: true },
    });
    return new Map(
      parameters.map((parameter) => [parameter.id, parameter.name]),
    );
  }

  private async toEntities(rows: PrismaRouteRow[]): Promise<FixedRoute[]> {
    const names = await this.loadWasteTypeNames(
      rows.flatMap((row) => row.stops),
    );
    return rows.map((row) => ({
      ...row,
      stops: row.stops.map((stop) => toStop(stop, names)),
    }));
  }

  private async toEntity(row: PrismaRouteRow): Promise<FixedRoute> {
    const [entity] = await this.toEntities([row]);
    return entity;
  }

  private async toStops(rows: PrismaStopRow[]): Promise<FixedRouteStop[]> {
    const names = await this.loadWasteTypeNames(rows);
    return rows.map((row) => toStop(row, names));
  }

  async create(
    organizationId: string,
    dto: FixedRouteToCreate,
  ): Promise<FixedRoute> {
    const row = await this.prisma.routeTemplate.create({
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
            wasteTypes: {
              create: stop.wasteTypeIds.map((wasteTypeId) => ({
                organizationId,
                wasteTypeId,
              })),
            },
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
    return this.toEntity(row);
  }

  async findAll(
    organizationId: string,
    filters: FixedRouteFilters,
  ): Promise<FixedRoute[]> {
    const search = filters.search?.trim();
    const hasSearch = !!search || (filters.clientIds?.length ?? 0) > 0;
    const matchedIds = hasSearch
      ? await this.searchRouteIds(organizationId, search, filters.clientIds)
      : null;
    if (matchedIds && matchedIds.length === 0) return [];
    const rows = await this.prisma.routeTemplate.findMany({
      where: {
        organizationId,
        deletedAt: null,
        clientId: null,
        id: matchedIds ? { in: matchedIds } : undefined,
        vehicleId: filters.vehicleId,
        weekdays: filters.weekday ? { has: filters.weekday } : undefined,
        driverId: filters.driverId,
      },
      include: FULL_INCLUDE,
      orderBy: { createdAt: 'asc' },
    });
    return this.toEntities(rows);
  }

  private async searchRouteIds(
    organizationId: string,
    search: string | undefined,
    clientIds: string[] | undefined,
  ): Promise<string[]> {
    const conditions: Prisma.Sql[] = [
      Prisma.sql`fr.organization_id = ${organizationId}::uuid`,
      Prisma.sql`fr.deleted_at IS NULL`,
      Prisma.sql`fr.client_id IS NULL`,
    ];
    if (search) {
      const condition = searchCondition(
        [
          Prisma.sql`v.plate`,
          Prisma.sql`v.name`,
          Prisma.sql`d.name`,
          Prisma.sql`fr.driver_id::text`,
          Prisma.sql`fr.id::text`,
          Prisma.sql`fr.name`,
          Prisma.sql`ds.name`,
          Prisma.sql`s.address`,
          Prisma.sql`s.client_id::text`,
          Prisma.sql`cm.name`,
          Prisma.sql`cm.document_number`,
          Prisma.sql`cm.role`,
        ],
        search,
      );
      if (condition) conditions.push(condition);
    }
    if (clientIds && clientIds.length > 0) {
      conditions.push(
        Prisma.sql`s.client_id::text IN (${Prisma.join(clientIds)})`,
      );
    }
    const where = Prisma.join(conditions, ' AND ');
    const from = Prisma.sql`route_templates fr
      LEFT JOIN vehicles v ON v.id = fr.vehicle_id
      LEFT JOIN drivers d ON d.id = fr.driver_id
      LEFT JOIN locations ds ON ds.id = fr.disposal_site_id
      LEFT JOIN route_template_stops s ON s.route_template_id = fr.id
      LEFT JOIN route_template_crew_members cm ON cm.route_template_id = fr.id`;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT DISTINCT fr.id FROM ${from} WHERE ${where}`,
    );
    return rows.map((row) => row.id);
  }

  async findById(id: string): Promise<FixedRoute | null> {
    const row = await this.prisma.routeTemplate.findUnique({
      where: { id, deletedAt: null },
      include: FULL_INCLUDE,
    });
    return row ? this.toEntity(row) : null;
  }

  async findActiveByWeekday(
    organizationId: string,
    weekday: string,
    date: Date,
  ): Promise<FixedRoute[]> {
    const rows = await this.prisma.routeTemplate.findMany({
      where: fixedRouteActiveOnWhere(organizationId, weekday, date),
      include: FULL_INCLUDE,
    });
    return this.toEntities(rows);
  }

  async findStopById(stopId: string): Promise<FixedRouteStop | null> {
    const row = await this.prisma.routeTemplateStop.findUnique({
      where: { id: stopId },
      include: WASTE_TYPES_INCLUDE,
    });
    if (!row) return null;
    const [stop] = await this.toStops([row]);
    return stop;
  }

  async findStopsByIds(stopIds: string[]): Promise<FixedRouteStop[]> {
    if (stopIds.length === 0) return [];
    const rows = await this.prisma.routeTemplateStop.findMany({
      where: { id: { in: stopIds } },
      include: WASTE_TYPES_INCLUDE,
    });
    return this.toStops(rows);
  }

  async findByIds(routeIds: string[]): Promise<FixedRoute[]> {
    if (routeIds.length === 0) return [];
    const rows = await this.prisma.routeTemplate.findMany({
      where: { id: { in: routeIds }, deletedAt: null },
      include: FULL_INCLUDE,
    });
    return this.toEntities(rows);
  }

  async update(id: string, dto: FixedRouteToUpdate): Promise<FixedRoute> {
    const row = await this.prisma.routeTemplate.update({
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
    return this.toEntity(row);
  }

  async findStopIdsWithHistory(stopIds: string[]): Promise<string[]> {
    if (stopIds.length === 0) return [];
    const rows = await this.prisma.routeTemplateStop.findMany({
      where: {
        id: { in: stopIds },
        OR: [{ scheduledServices: { some: {} } }, { exclusions: { some: {} } }],
      },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  async replaceStops(
    fixedRouteId: string,
    stops: FixedRouteStopInput[],
  ): Promise<FixedRoute> {
    try {
      await this.writeStops(fixedRouteId, stops);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        FOREIGN_KEY_ERROR_CODES.includes(error.code)
      ) {
        throw new FixedRouteStopHasHistoryError();
      }
      throw error;
    }
    const fixedRoute = await this.findById(fixedRouteId);
    return fixedRoute!;
  }

  private async writeStops(
    fixedRouteId: string,
    stops: FixedRouteStopInput[],
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const route = await tx.routeTemplate.findUniqueOrThrow({
        where: { id: fixedRouteId },
        select: { organizationId: true },
      });
      const { organizationId } = route;
      const current = await tx.routeTemplateStop.findMany({
        where: { fixedRouteId },
      });
      const currentByClientId = new Map(
        current.map((stop) => [stop.clientId, stop]),
      );
      const nextClientIds = new Set(stops.map((stop) => stop.clientId));

      await tx.routeTemplateStop.deleteMany({
        where: {
          id: {
            in: current
              .filter((stop) => !nextClientIds.has(stop.clientId))
              .map((stop) => stop.id),
          },
        },
      });

      const today = bogotaTodayDate();
      for (const [index, stop] of stops.entries()) {
        const existing = currentByClientId.get(stop.clientId);
        const data = {
          lat: stop.lat ?? null,
          lng: stop.lng ?? null,
          address: stop.address ?? null,
          order: index,
        };
        const stopId = existing
          ? (
              await tx.routeTemplateStop.update({
                where: { id: existing.id },
                data,
              })
            ).id
          : (
              await tx.routeTemplateStop.create({
                data: { fixedRouteId, clientId: stop.clientId, ...data },
              })
            ).id;

        await tx.routeTemplateStopLine.deleteMany({
          where: { fixedRouteStopId: stopId },
        });
        await tx.routeTemplateStopLine.createMany({
          data: stop.wasteTypeIds.map((wasteTypeId) => ({
            organizationId,
            fixedRouteStopId: stopId,
            wasteTypeId,
          })),
        });

        if (!existing) continue;
        const pending = await tx.tripStop.findMany({
          where: {
            fixedRouteStopId: stopId,
            serviceDate: { gte: today },
            status: 'PROGRAMADO',
            result: null,
          },
          select: { id: true },
        });
        if (pending.length === 0) continue;
        const serviceIds = pending.map((service) => service.id);
        await tx.tripStopLine.deleteMany({
          where: { scheduledServiceId: { in: serviceIds } },
        });
        await tx.tripStopLine.createMany({
          data: serviceIds.flatMap((scheduledServiceId) =>
            stop.wasteTypeIds.map((wasteTypeId) => ({
              organizationId,
              scheduledServiceId,
              wasteTypeId,
            })),
          ),
        });
      }
    });
  }

  async replaceCrew(
    fixedRouteId: string,
    crew: CrewMemberInput[],
  ): Promise<FixedRoute> {
    await this.prisma.$transaction([
      this.prisma.routeTemplateCrewMember.deleteMany({
        where: { fixedRouteId },
      }),
      this.prisma.routeTemplateCrewMember.createMany({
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

  async setActive(id: string, isActive: boolean): Promise<FixedRoute> {
    const row = await this.prisma.routeTemplate.update({
      where: { id },
      data: { isActive },
      include: FULL_INCLUDE,
    });
    return this.toEntity(row);
  }

  async remove(id: string): Promise<FixedRoute> {
    const row = await this.prisma.routeTemplate.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: FULL_INCLUDE,
    });
    return this.toEntity(row);
  }
}
