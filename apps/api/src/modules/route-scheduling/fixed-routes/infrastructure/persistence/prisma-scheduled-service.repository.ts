import { Injectable } from '@nestjs/common';
import {
  SCHEDULED_SERVICE_COMPLETED_STATUSES,
  normalizeScheduleSearch,
} from '@repo/shared';
import { Prisma } from '@prisma/client';
import type {
  ScheduledService as PrismaScheduledService,
  ScheduledServiceResult as PrismaScheduledServiceResult,
  ScheduledServiceDischarge as PrismaScheduledServiceDischarge,
  ScheduledServiceCrewMember as PrismaScheduledServiceCrewMember,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  ScheduledService,
  ScheduledServicePriority,
  ScheduledServiceStatus,
} from '../../domain/entities/scheduled-service.entity';
import {
  AdHocScheduledServiceToUpsert,
  CompleteWithResultInput,
  DriverServiceScope,
  ScheduledServiceLockedError,
  ScheduledServicePage,
  ScheduledServicePageFilter,
  ScheduledServiceRepositoryPort,
  ScheduledServiceToUpsert,
  ScheduledServiceUpdateData,
  ScheduleSummaryRow,
} from '../../domain/ports/scheduled-service.repository.port';
import { upsertResultInTx } from './prisma-scheduled-service-result.repository';
import { ScheduledServiceNumberService } from '../../application/scheduled-service-number.service';

const STAGE_TIMESTAMP: Partial<
  Record<ScheduledServiceStatus, 'confirmedAt' | 'startedAt' | 'arrivedAt'>
> = {
  CONFIRMADO: 'confirmedAt',
  EN_RUTA: 'startedAt',
  RECOLECTANDO: 'arrivedAt',
};

const COMPLETED_STATUSES: ScheduledServiceStatus[] = [
  ...SCHEDULED_SERVICE_COMPLETED_STATUSES,
];

const EDITABLE_STATUSES: ScheduledServiceStatus[] = [
  'PROGRAMADO',
  'CONFIRMADO',
];

const CREW_INCLUDE = { crew: { orderBy: { createdAt: 'asc' as const } } };
const FULL_INCLUDE = {
  result: { include: { discharges: true } },
  ...CREW_INCLUDE,
} as const;

type PrismaScheduledServiceWithResult = PrismaScheduledService & {
  result:
    | (PrismaScheduledServiceResult & {
        discharges: PrismaScheduledServiceDischarge[];
      })
    | null;
  crew: PrismaScheduledServiceCrewMember[];
};

function toScheduledService(
  row: PrismaScheduledServiceWithResult,
): ScheduledService {
  if (!row.result) return { ...row, result: null };
  return {
    ...row,
    result: {
      ...row.result,
      discharges: row.result.discharges.map((discharge) => ({
        id: discharge.id,
        wasteTypeId: discharge.wasteTypeId,
        quantity: discharge.quantity.toNumber(),
        measurementUnitId: discharge.measurementUnitId,
      })),
    },
  };
}

function toScheduledServiceOrNull(
  row: PrismaScheduledServiceWithResult | null,
): ScheduledService | null {
  return row ? toScheduledService(row) : null;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

function toCrewCreate(member: {
  name: string;
  documentNumber: string;
  role?: string | null;
  email?: string | null;
}) {
  return {
    name: member.name,
    documentNumber: member.documentNumber,
    role: member.role ?? null,
    email: member.email ?? null,
  };
}

function driverScopeWhere(scope: DriverServiceScope) {
  return {
    organizationId: scope.organizationId,
    OR: [
      { driverId: scope.driverId },
      ...(scope.fixedRouteIds.length > 0
        ? [{ driverId: null, fixedRouteId: { in: scope.fixedRouteIds } }]
        : []),
    ],
  };
}

@Injectable()
export class PrismaScheduledServiceRepository implements ScheduledServiceRepositoryPort {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scheduledServiceNumberService: ScheduledServiceNumberService,
  ) {}

  async findByDate(
    organizationId: string,
    date: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: { organizationId, serviceDate: date },
      orderBy: { createdAt: 'asc' },
      include: FULL_INCLUDE,
    });
    return rows.map(toScheduledService);
  }

  async findPage(
    organizationId: string,
    filter: ScheduledServicePageFilter,
  ): Promise<ScheduledServicePage> {
    const conditions: Prisma.Sql[] = [
      Prisma.sql`ss.organization_id = ${organizationId}`,
      Prisma.sql`ss.service_date >= ${filter.startDate}::date`,
      Prisma.sql`ss.service_date <= ${filter.endDate}::date`,
    ];
    if (filter.date) {
      conditions.push(Prisma.sql`ss.service_date = ${filter.date}::date`);
    }
    if (filter.vehicleId) {
      conditions.push(Prisma.sql`ss.vehicle_id = ${filter.vehicleId}`);
    }
    if (filter.driverId) {
      conditions.push(Prisma.sql`ss.driver_id = ${filter.driverId}::uuid`);
    }
    if (filter.statuses?.length) {
      conditions.push(
        Prisma.sql`ss.status::text IN (${Prisma.join(filter.statuses)})`,
      );
    }
    if (filter.priorities?.length) {
      conditions.push(
        Prisma.sql`ss.priority::text IN (${Prisma.join(filter.priorities)})`,
      );
    }
    if (filter.source) {
      conditions.push(Prisma.sql`ss.source_type::text = ${filter.source}`);
    }
    const needle = normalizeScheduleSearch(filter.search ?? '');
    if (needle) {
      const pattern = `%${escapeLike(needle)}%`;
      const compact = `%${escapeLike(needle.replace(/ /g, ''))}%`;
      const columns = [
        Prisma.sql`ss.label`,
        Prisma.sql`ss.service_number`,
        Prisma.sql`v.plate`,
        Prisma.sql`COALESCE(d.name, ss.driver_name)`,
      ];
      const matches = columns.map(
        (column) =>
          Prisma.sql`(f_unaccent(${column}) ILIKE ${pattern} OR replace(replace(f_unaccent(${column}), ' ', ''), '-', '') ILIKE ${compact})`,
      );
      conditions.push(Prisma.sql`(${Prisma.join(matches, ' OR ')})`);
    }
    const where = Prisma.join(conditions, ' AND ');
    const from = Prisma.sql`scheduled_services ss LEFT JOIN vehicles v ON v.id::text = ss.vehicle_id LEFT JOIN drivers d ON d.id = ss.driver_id`;
    const order = Prisma.sql`ORDER BY upper(v.plate) COLLATE "C" ASC NULLS LAST, ss.service_date ASC, ss.pickup_time ASC NULLS FIRST, ss.created_at ASC, ss.id ASC`;
    const [rows, counts, previous] = await Promise.all([
      this.prisma.$queryRaw<{ id: string }[]>(
        Prisma.sql`SELECT ss.id FROM ${from} WHERE ${where} ${order} LIMIT ${filter.limit} OFFSET ${filter.offset}`,
      ),
      this.prisma.$queryRaw<{ total: bigint }[]>(
        Prisma.sql`SELECT COUNT(*) AS total FROM ${from} WHERE ${where}`,
      ),
      filter.offset > 0
        ? this.prisma.$queryRaw<{ vehicle_id: string }[]>(
            Prisma.sql`SELECT ss.vehicle_id FROM ${from} WHERE ${where} ${order} LIMIT 1 OFFSET ${filter.offset - 1}`,
          )
        : Promise.resolve<{ vehicle_id: string }[]>([]),
    ]);
    const ids = rows.map((row) => row.id);
    const found = ids.length
      ? await this.prisma.scheduledService.findMany({
          where: { id: { in: ids } },
          include: FULL_INCLUDE,
        })
      : [];
    const byId = new Map(found.map((row) => [row.id, row]));
    const items = ids
      .map((id) => byId.get(id))
      .filter((row): row is (typeof found)[number] => !!row)
      .map(toScheduledService);
    return {
      items,
      total: Number(counts[0]?.total ?? 0),
      previousVehicleId: previous[0]?.vehicle_id ?? null,
    };
  }

  async summarizeRange(
    organizationId: string,
    startDate: string,
    endDate: string,
  ): Promise<ScheduleSummaryRow[]> {
    const rows = await this.prisma.$queryRaw<
      { vehicle_id: string; date: string; count: number; load: number }[]
    >(
      Prisma.sql`SELECT vehicle_id, service_date::text AS date, COUNT(*)::int AS count, COALESCE(SUM(estimated_load), 0)::float8 AS load FROM scheduled_services WHERE organization_id = ${organizationId} AND service_date >= ${startDate}::date AND service_date <= ${endDate}::date GROUP BY vehicle_id, service_date`,
    );
    return rows.map((row) => ({
      vehicleId: row.vehicle_id,
      date: row.date,
      count: row.count,
      load: row.load,
    }));
  }

  async findByVehicleAndDate(
    organizationId: string,
    vehicleId: string,
    date: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: { organizationId, vehicleId, serviceDate: date },
      orderBy: { createdAt: 'asc' },
      include: FULL_INCLUDE,
    });
    return rows.map(toScheduledService);
  }

  async upsert(data: ScheduledServiceToUpsert): Promise<ScheduledService> {
    const row = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.scheduledService.findUnique({
        where: {
          fixedRouteStopId_serviceDate: {
            fixedRouteStopId: data.fixedRouteStopId,
            serviceDate: data.serviceDate,
          },
        },
        include: FULL_INCLUDE,
      });
      if (existing) return existing;

      const serviceNumber = await this.scheduledServiceNumberService.next(
        tx,
        data.organizationId,
      );
      return tx.scheduledService.create({
        data: { ...data, sourceType: 'FIXED_ROUTE', serviceNumber },
        include: FULL_INCLUDE,
      });
    });
    return toScheduledService(row);
  }

  async deleteByStopAndDate(
    fixedRouteStopId: string,
    date: Date,
  ): Promise<void> {
    await this.prisma.scheduledService.deleteMany({
      where: {
        fixedRouteStopId,
        serviceDate: date,
        status: { notIn: COMPLETED_STATUSES },
      },
    });
  }

  async hasCompletedForStopAndDate(
    fixedRouteStopId: string,
    date: Date,
  ): Promise<boolean> {
    const count = await this.prisma.scheduledService.count({
      where: {
        fixedRouteStopId,
        serviceDate: date,
        status: { in: COMPLETED_STATUSES },
      },
    });
    return count > 0;
  }

  async upsertAdHoc(
    data: AdHocScheduledServiceToUpsert,
  ): Promise<ScheduledService> {
    const { crew, ...rest } = data;
    const row = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.scheduledService.findUnique({
        where: { externalRequestId: data.externalRequestId },
      });
      if (existing) {
        if (COMPLETED_STATUSES.includes(existing.status)) {
          throw new ScheduledServiceLockedError();
        }
        const { count } = await tx.scheduledService.updateMany({
          where: { id: existing.id, status: { notIn: COMPLETED_STATUSES } },
          data: {
            vehicleId: rest.vehicleId,
            clientId: rest.clientId,
            serviceDate: rest.serviceDate,
            pickupTime: rest.pickupTime,
            durationMinutes: rest.durationMinutes,
            driverId: rest.driverId,
            driverName: rest.driverName,
            label: rest.label,
            estimatedLoad: rest.estimatedLoad,
            notificationEmail: rest.notificationEmail,
            priority: rest.priority,
          },
        });
        if (count === 0) throw new ScheduledServiceLockedError();
        await tx.scheduledServiceCrewMember.deleteMany({
          where: { scheduledServiceId: existing.id },
        });
        if (crew.length > 0) {
          await tx.scheduledServiceCrewMember.createMany({
            data: crew.map((member) => ({
              scheduledServiceId: existing.id,
              ...toCrewCreate(member),
            })),
          });
        }
        return tx.scheduledService.findUniqueOrThrow({
          where: { id: existing.id },
          include: FULL_INCLUDE,
        });
      }

      const serviceNumber = await this.scheduledServiceNumberService.next(
        tx,
        data.organizationId,
      );
      return tx.scheduledService.create({
        data: {
          ...rest,
          sourceType: 'AD_HOC',
          serviceNumber,
          crew: { create: crew.map(toCrewCreate) },
        },
        include: FULL_INCLUDE,
      });
    });
    return toScheduledService(row);
  }

  async deleteByExternalRequestId(externalRequestId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const locked = await tx.scheduledService.count({
        where: { externalRequestId, status: { in: COMPLETED_STATUSES } },
      });
      if (locked > 0) throw new ScheduledServiceLockedError();
      await tx.scheduledService.deleteMany({
        where: { externalRequestId },
      });
    });
  }

  async findByExternalRequestId(
    externalRequestId: string,
  ): Promise<ScheduledService | null> {
    const row = await this.prisma.scheduledService.findUnique({
      where: { externalRequestId },
      include: FULL_INCLUDE,
    });
    return toScheduledServiceOrNull(row);
  }

  async findById(id: string): Promise<ScheduledService | null> {
    const row = await this.prisma.scheduledService.findUnique({
      where: { id },
      include: FULL_INCLUDE,
    });
    return toScheduledServiceOrNull(row);
  }

  async deleteById(id: string): Promise<void> {
    await this.prisma.scheduledService.delete({ where: { id } });
  }

  async findAllByDateWithNotificationPending(
    date: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: {
        serviceDate: date,
        notificationEmail: { not: null },
        notificationSentAt: null,
      },
      include: FULL_INCLUDE,
    });
    return rows.map(toScheduledService);
  }

  async markNotificationSent(id: string): Promise<void> {
    await this.prisma.scheduledService.update({
      where: { id },
      data: { notificationSentAt: new Date() },
    });
  }

  async updateStatus(
    id: string,
    status: ScheduledServiceStatus,
    completedAt?: Date | null,
  ): Promise<ScheduledService> {
    const row = await this.prisma.scheduledService.update({
      where: { id },
      data: {
        status,
        ...(completedAt === undefined
          ? {}
          : {
              completedAt,
              ...(completedAt === null ? { completedByDriverId: null } : {}),
            }),
      },
      include: FULL_INCLUDE,
    });
    return toScheduledService(row);
  }

  async findForDriverOnDate(
    scope: DriverServiceScope,
    date: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: {
        ...driverScopeWhere(scope),
        serviceDate: date,
        status: { not: 'CANCELADO' },
      },
      orderBy: [{ pickupTime: 'asc' }, { createdAt: 'asc' }],
      include: FULL_INCLUDE,
    });
    return rows.map(toScheduledService);
  }

  async findDriverUpcomingAdHoc(
    scope: DriverServiceScope,
    from: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: {
        organizationId: scope.organizationId,
        driverId: scope.driverId,
        sourceType: 'AD_HOC',
        serviceDate: { gte: from },
        status: { not: 'CANCELADO' },
      },
      orderBy: [
        { serviceDate: 'asc' },
        { pickupTime: 'asc' },
        { createdAt: 'asc' },
      ],
      include: FULL_INCLUDE,
    });
    return rows.map(toScheduledService);
  }

  async findDriverHistory(
    scope: DriverServiceScope,
    before: Date,
    skip: number,
    take: number,
  ): Promise<{ items: ScheduledService[]; total: number }> {
    const where = { ...driverScopeWhere(scope), serviceDate: { lt: before } };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.scheduledService.findMany({
        where,
        orderBy: [{ serviceDate: 'desc' }, { pickupTime: 'asc' }],
        skip,
        take,
        include: FULL_INCLUDE,
      }),
      this.prisma.scheduledService.count({ where }),
    ]);
    return { items: rows.map(toScheduledService), total };
  }

  async advanceStatus(
    id: string,
    from: ScheduledServiceStatus,
    to: ScheduledServiceStatus,
    at: Date,
    driverId?: string,
  ): Promise<ScheduledService | null> {
    const timestamp = STAGE_TIMESTAMP[to];
    const { count } = await this.prisma.scheduledService.updateMany({
      where: {
        id,
        status: from,
        ...(driverId ? { OR: [{ driverId }, { driverId: null }] } : {}),
      },
      data: { status: to, ...(timestamp ? { [timestamp]: at } : {}) },
    });
    if (count === 0) return null;
    return this.findById(id);
  }

  async completeWithResult(
    input: CompleteWithResultInput,
  ): Promise<ScheduledService | null> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.scheduledService.updateMany({
        where: { id: input.id, status: 'RECOLECTANDO' },
        data: {
          status: input.status,
          completedAt: input.completedAt,
          completedByDriverId: input.driverId,
        },
      });
      if (count === 0) return null;
      await upsertResultInTx(tx, {
        organizationId: input.organizationId,
        scheduledServiceId: input.id,
        executionResult: 'EJECUTADO',
        servicesAttendedCount: 1,
        discharges: input.discharges,
        recordedByUserId: input.userId,
        manifestNumber: input.manifestNumber,
        photoStoragePath: input.photoStoragePath,
        photoMimeType: input.photoMimeType,
      });
      const row = await tx.scheduledService.findUniqueOrThrow({
        where: { id: input.id },
        include: FULL_INCLUDE,
      });
      return toScheduledService(row);
    });
  }

  async hasDisposalTripEntry(id: string): Promise<boolean> {
    const count = await this.prisma.disposalTripEntry.count({
      where: { scheduledServiceId: id },
    });
    return count > 0;
  }

  async updatePriority(
    id: string,
    priority: ScheduledServicePriority,
  ): Promise<ScheduledService> {
    const row = await this.prisma.scheduledService.update({
      where: { id },
      data: { priority },
      include: FULL_INCLUDE,
    });
    return toScheduledService(row);
  }

  async updateService(
    id: string,
    data: ScheduledServiceUpdateData,
  ): Promise<ScheduledService> {
    const { crew, ...fields } = data;
    const row = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.scheduledService.updateMany({
        where: { id, status: { in: EDITABLE_STATUSES } },
        data: fields,
      });
      if (count === 0) throw new ScheduledServiceLockedError();
      if (crew) {
        await tx.scheduledServiceCrewMember.deleteMany({
          where: { scheduledServiceId: id },
        });
        if (crew.length > 0) {
          await tx.scheduledServiceCrewMember.createMany({
            data: crew.map((member) => ({
              scheduledServiceId: id,
              ...toCrewCreate(member),
            })),
          });
        }
      }
      return tx.scheduledService.findUniqueOrThrow({
        where: { id },
        include: FULL_INCLUDE,
      });
    });
    return toScheduledService(row);
  }

  async reassignVehicle(
    organizationId: string,
    fromVehicleId: string,
    toVehicleId: string,
    date: Date,
  ): Promise<ScheduledService[]> {
    const affected = await this.prisma.scheduledService.findMany({
      where: {
        organizationId,
        vehicleId: fromVehicleId,
        serviceDate: date,
        status: { notIn: COMPLETED_STATUSES },
      },
      select: { id: true },
    });
    if (affected.length === 0) return [];

    const ids = affected.map((row) => row.id);
    await this.prisma.scheduledService.updateMany({
      where: { id: { in: ids }, status: { notIn: COMPLETED_STATUSES } },
      data: { vehicleId: toVehicleId },
    });
    const rows = await this.prisma.scheduledService.findMany({
      where: { id: { in: ids } },
      orderBy: { createdAt: 'asc' },
      include: FULL_INCLUDE,
    });
    return rows.map(toScheduledService);
  }
}
