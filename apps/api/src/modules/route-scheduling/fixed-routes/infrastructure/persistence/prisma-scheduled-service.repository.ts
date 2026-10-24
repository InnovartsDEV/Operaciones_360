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
  ScheduledServiceResultPhoto as PrismaScheduledServiceResultPhoto,
  ScheduledServiceCrewMember as PrismaScheduledServiceCrewMember,
  ScheduledServiceWasteType as PrismaScheduledServiceWasteType,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service';
import {
  RouteExclusion,
  ScheduledService,
  ScheduledServicePriority,
  ScheduledServiceStatus,
} from '../../domain/entities/scheduled-service.entity';
import {
  AdHocScheduledServiceToUpsert,
  CompleteWithResultInput,
  RegisterClientArrivalInput,
  DriverServiceScope,
  ExcludeStopOnDateInput,
  FixedRouteReschedule,
  FixedRouteRescheduleConflictError,
  FixedRouteStopOccupiedError,
  RouteStopAlreadyExcludedError,
  ScheduledServiceHasCollectionError,
  ScheduledServiceHasResultError,
  ScheduledServiceLockedError,
  ScheduledServicePage,
  ScheduledServicePageFilter,
  ScheduledServiceRepositoryPort,
  ScheduledServiceStaleError,
  ScheduledServiceToUpsert,
  ScheduledServiceUpdateData,
  ScheduleSummaryRow,
} from '../../domain/ports/scheduled-service.repository.port';
import { upsertResultInTx } from './prisma-scheduled-service-result.repository';
import { ScheduledServiceNumberService } from '../../application/scheduled-service-number.service';
import { isUniqueViolation } from '../../../domain/unique-violation';
import { routeServesStopOn } from './fixed-route-active.where';
import { lockFixedRouteStop } from './fixed-route-stop-lock';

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
const WASTE_TYPES_INCLUDE = {
  wasteTypes: {
    orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }],
  },
};
const FULL_INCLUDE = {
  result: {
    include: {
      discharges: true,
      photos: { orderBy: { position: 'asc' as const } },
    },
  },
  ...CREW_INCLUDE,
  ...WASTE_TYPES_INCLUDE,
} as const;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PrismaScheduledServiceWithResult = PrismaScheduledService & {
  result:
    | (PrismaScheduledServiceResult & {
        discharges: PrismaScheduledServiceDischarge[];
        photos: PrismaScheduledServiceResultPhoto[];
      })
    | null;
  crew: PrismaScheduledServiceCrewMember[];
  wasteTypes: PrismaScheduledServiceWasteType[];
};

function toScheduledService(
  row: PrismaScheduledServiceWithResult,
  wasteTypeNames: Map<string, string>,
): ScheduledService {
  const wasteTypes = row.wasteTypes.flatMap((item) => {
    const name = wasteTypeNames.get(item.wasteTypeId);
    return name === undefined ? [] : [{ id: item.wasteTypeId, name }];
  });
  if (!row.result) return { ...row, wasteTypes, result: null };
  return {
    ...row,
    wasteTypes,
    result: {
      ...row.result,
      photos: row.result.photos.map((photo) => ({
        id: photo.id,
        storagePath: photo.storagePath,
        mimeType: photo.mimeType,
        position: photo.position,
      })),
      discharges: row.result.discharges.map((discharge) => ({
        id: discharge.id,
        consecutive: discharge.consecutive,
        wasteTypeId: discharge.wasteTypeId,
        quantity: discharge.quantity.toNumber(),
        measurementUnitId: discharge.measurementUnitId,
      })),
    },
  };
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

async function replaceWasteTypes(
  tx: Prisma.TransactionClient,
  scheduledServiceId: string,
  organizationId: string,
  wasteTypeIds: string[],
): Promise<void> {
  await tx.scheduledServiceWasteType.deleteMany({
    where: { scheduledServiceId },
  });
  if (wasteTypeIds.length > 0) {
    await tx.scheduledServiceWasteType.createMany({
      data: wasteTypeIds.map((wasteTypeId) => ({
        scheduledServiceId,
        organizationId,
        wasteTypeId,
      })),
    });
  }
}

async function lockAndVerifyForReschedule(
  tx: Prisma.TransactionClient,
  serviceId: string,
  reschedule: FixedRouteReschedule,
): Promise<void> {
  const rows = await tx.$queryRaw<{ service_date: Date; status: string }[]>(
    Prisma.sql`SELECT service_date, status::text AS status FROM scheduled_services WHERE id = ${serviceId}::uuid FOR UPDATE`,
  );
  const current = rows[0];
  if (
    !current ||
    current.service_date.getTime() !== reschedule.fromDate.getTime()
  ) {
    throw new ScheduledServiceStaleError();
  }
  if (!EDITABLE_STATUSES.includes(current.status as ScheduledServiceStatus)) {
    throw new ScheduledServiceLockedError();
  }
  const results = await tx.scheduledServiceResult.count({
    where: { scheduledServiceId: serviceId },
  });
  if (results > 0) throw new ScheduledServiceHasResultError();
}

async function applyFixedRouteReschedule(
  tx: Prisma.TransactionClient,
  serviceId: string,
  reschedule: FixedRouteReschedule,
): Promise<void> {
  const { organizationId, fixedRouteStopId, fromDate, toDate, reason } =
    reschedule;
  const occupant = await tx.scheduledService.findFirst({
    where: { fixedRouteStopId, serviceDate: toDate, id: { not: serviceId } },
    select: { serviceNumber: true },
  });
  if (occupant) throw new FixedRouteStopOccupiedError(occupant.serviceNumber);

  const targetExclusion = await tx.routeExclusion.findUnique({
    where: { fixedRouteStopId_date: { fixedRouteStopId, date: toDate } },
  });
  if (targetExclusion?.rescheduledServiceId === serviceId) {
    const oldest = await tx.routeExclusion.findFirst({
      where: { rescheduledServiceId: serviceId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    await tx.routeExclusion.delete({ where: { id: targetExclusion.id } });
    if (oldest?.id === targetExclusion.id) {
      await tx.routeExclusion.updateMany({
        where: { rescheduledServiceId: serviceId },
        data: { rescheduledServiceId: null },
      });
    }
  } else if (
    !targetExclusion &&
    (await routeServesStopOn(tx, organizationId, fixedRouteStopId, toDate))
  ) {
    throw new FixedRouteRescheduleConflictError();
  }

  const originExclusion = await tx.routeExclusion.findUnique({
    where: { fixedRouteStopId_date: { fixedRouteStopId, date: fromDate } },
  });
  if (
    !originExclusion &&
    (await routeServesStopOn(tx, organizationId, fixedRouteStopId, fromDate))
  ) {
    await tx.routeExclusion.create({
      data: {
        organizationId,
        fixedRouteStopId,
        date: fromDate,
        reason,
        rescheduledServiceId: serviceId,
      },
    });
  }
}

function driverScopeWhere(scope: DriverServiceScope) {
  return {
    organizationId: scope.organizationId,
    OR: [
      { driverId: scope.driverId },
      ...(scope.fixedRouteIds.length > 0
        ? [{ driverId: null, fixedRouteId: { in: scope.fixedRouteIds } }]
        : []),
      ...(scope.vehicleIds.length > 0
        ? [{ vehicleId: { in: scope.vehicleIds } }]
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

  private async loadWasteTypeNames(
    rows: PrismaScheduledServiceWithResult[],
  ): Promise<Map<string, string>> {
    const ids = new Set<string>();
    const organizationIds = new Set<string>();
    for (const row of rows) {
      for (const item of row.wasteTypes) {
        if (UUID_PATTERN.test(item.wasteTypeId)) ids.add(item.wasteTypeId);
        organizationIds.add(row.organizationId);
      }
    }
    if (ids.size === 0) return new Map();
    const parameters = await this.prisma.tipoResiduo.findMany({
      where: {
        id: { in: [...ids] },
        organizationId: { in: [...organizationIds] },
      },
      select: { id: true, name: true },
    });
    return new Map(
      parameters.map((parameter) => [parameter.id, parameter.name]),
    );
  }

  private async toEntities(
    rows: PrismaScheduledServiceWithResult[],
  ): Promise<ScheduledService[]> {
    const names = await this.loadWasteTypeNames(rows);
    return rows.map((row) => toScheduledService(row, names));
  }

  private async toEntity(
    row: PrismaScheduledServiceWithResult,
  ): Promise<ScheduledService> {
    const names = await this.loadWasteTypeNames([row]);
    return toScheduledService(row, names);
  }

  private async toEntityOrNull(
    row: PrismaScheduledServiceWithResult | null,
  ): Promise<ScheduledService | null> {
    return row ? this.toEntity(row) : null;
  }

  async findByDate(
    organizationId: string,
    date: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: { organizationId, serviceDate: date },
      orderBy: { createdAt: 'asc' },
      include: FULL_INCLUDE,
    });
    return this.toEntities(rows);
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
    if (filter.overdue) {
      conditions.push(
        Prisma.sql`ss.status::text NOT IN ('PENDIENTE_INGRESO', 'EJECUTADO', 'CANCELADO')`,
      );
      conditions.push(
        Prisma.sql`(ss.service_date::timestamp + interval '1 day') < (now() AT TIME ZONE 'America/Bogota')`,
      );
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
      .filter((row): row is (typeof found)[number] => !!row);
    return {
      items: await this.toEntities(items),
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
    return this.toEntities(rows);
  }

  async findByVehicleForTrip(
    organizationId: string,
    vehicleId: string,
    date: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: {
        organizationId,
        vehicleId,
        OR: [
          { serviceDate: date },
          { serviceDate: { lt: date }, isClientDelivery: true },
          { serviceDate: { lt: date }, status: 'PENDIENTE_INGRESO' },
        ],
      },
      orderBy: { createdAt: 'asc' },
      include: FULL_INCLUDE,
    });
    return this.toEntities(rows);
  }

  async findClientDeliveriesDue(
    organizationId: string,
    vehicleId: string,
    upToDate: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: {
        organizationId,
        vehicleId,
        isClientDelivery: true,
        serviceDate: { lte: upToDate },
        status: { in: ['PROGRAMADO', 'CONFIRMADO'] },
      },
      orderBy: [{ serviceDate: 'asc' }, { createdAt: 'asc' }],
      include: FULL_INCLUDE,
    });
    return this.toEntities(rows);
  }

  async registerClientArrival(
    input: RegisterClientArrivalInput,
  ): Promise<string[]> {
    return this.prisma.$transaction(async (tx) => {
      const done: string[] = [];
      for (const id of input.serviceIds) {
        const row = await tx.scheduledService.findFirst({
          where: {
            id,
            organizationId: input.organizationId,
            isClientDelivery: true,
            status: { in: ['PROGRAMADO', 'CONFIRMADO'] },
          },
          include: { wasteTypes: true },
        });
        if (!row) continue;
        const { count } = await tx.scheduledService.updateMany({
          where: { id, status: { in: ['PROGRAMADO', 'CONFIRMADO'] } },
          data: {
            status: 'PENDIENTE_INGRESO',
            completedAt: input.at,
            arrivedAt: row.arrivedAt ?? input.at,
            completedByDriverId: row.driverId,
          },
        });
        if (count === 0) continue;
        await upsertResultInTx(tx, {
          organizationId: input.organizationId,
          scheduledServiceId: id,
          executionResult: 'EJECUTADO',
          servicesAttendedCount: 1,
          discharges: row.wasteTypes.flatMap((item) =>
            item.declaredQuantity && item.measurementUnitId
              ? [
                  {
                    wasteTypeId: item.wasteTypeId,
                    quantity: item.declaredQuantity.toNumber(),
                    measurementUnitId: item.measurementUnitId,
                  },
                ]
              : [],
          ),
          recordedByUserId: input.userId,
          manifestNumber: input.manifestNumber,
        });
        done.push(id);
      }
      return done;
    });
  }

  async upsert(
    data: ScheduledServiceToUpsert,
  ): Promise<ScheduledService | null> {
    const row = await this.prisma.$transaction(async (tx) => {
      await lockFixedRouteStop(tx, data.fixedRouteStopId);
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

      const exclusion = await tx.routeExclusion.findUnique({
        where: {
          fixedRouteStopId_date: {
            fixedRouteStopId: data.fixedRouteStopId,
            date: data.serviceDate,
          },
        },
        select: { id: true },
      });
      if (exclusion) return null;

      const serviceNumber = await this.scheduledServiceNumberService.next(
        tx,
        data.organizationId,
      );
      const { wasteTypeIds, clientDelivery, ...fields } = data;
      return tx.scheduledService.create({
        data: {
          ...fields,
          sourceType: 'FIXED_ROUTE',
          serviceNumber,
          ...(clientDelivery
            ? {
                isClientDelivery: true,
                pickupTime: clientDelivery.pickupTime,
                referenceWasteRequestId: clientDelivery.referenceWasteRequestId,
              }
            : {}),
          wasteTypes: {
            create: clientDelivery
              ? clientDelivery.wastes.map((waste) => ({
                  organizationId: data.organizationId,
                  wasteTypeId: waste.wasteTypeId,
                  declaredQuantity: waste.declaredQuantity,
                  measurementUnitId: waste.measurementUnitId,
                }))
              : wasteTypeIds.map((wasteTypeId) => ({
                  organizationId: data.organizationId,
                  wasteTypeId,
                })),
          },
        },
        include: FULL_INCLUDE,
      });
    });
    return row ? this.toEntity(row) : null;
  }

  async excludeStopOnDate(
    input: ExcludeStopOnDateInput,
  ): Promise<RouteExclusion> {
    const { organizationId, fixedRouteStopId, date } = input;
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockFixedRouteStop(tx, fixedRouteStopId);
        const service = await tx.scheduledService.findUnique({
          where: {
            fixedRouteStopId_serviceDate: {
              fixedRouteStopId,
              serviceDate: date,
            },
          },
          include: { result: true },
        });
        if (
          service &&
          (COMPLETED_STATUSES.includes(service.status) || service.result)
        ) {
          throw new ScheduledServiceHasCollectionError();
        }
        const existing = await tx.routeExclusion.findUnique({
          where: { fixedRouteStopId_date: { fixedRouteStopId, date } },
        });
        if (existing) {
          if (!service) throw new RouteStopAlreadyExcludedError();
          await tx.scheduledService.deleteMany({
            where: { fixedRouteStopId, serviceDate: date },
          });
          if (!existing.rescheduledServiceId) return existing;
          return tx.routeExclusion.update({
            where: { id: existing.id },
            data: {
              rescheduledServiceId: null,
              reason: input.reason ?? existing.reason,
            },
          });
        }
        const created = await tx.routeExclusion.create({
          data: {
            organizationId,
            fixedRouteStopId,
            date,
            reason: input.reason ?? null,
          },
        });
        if (service) {
          await tx.scheduledService.deleteMany({
            where: { fixedRouteStopId, serviceDate: date },
          });
        }
        return created;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new RouteStopAlreadyExcludedError();
      throw error;
    }
  }

  async upsertAdHoc(
    data: AdHocScheduledServiceToUpsert,
  ): Promise<ScheduledService> {
    const { crew, wasteTypeIds, ...rest } = data;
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
        await replaceWasteTypes(
          tx,
          existing.id,
          existing.organizationId,
          wasteTypeIds,
        );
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
          wasteTypes: {
            create: wasteTypeIds.map((wasteTypeId) => ({
              organizationId: data.organizationId,
              wasteTypeId,
            })),
          },
        },
        include: FULL_INCLUDE,
      });
    });
    return this.toEntity(row);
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
    return this.toEntityOrNull(row);
  }

  async findById(id: string): Promise<ScheduledService | null> {
    const row = await this.prisma.scheduledService.findUnique({
      where: { id },
      include: FULL_INCLUDE,
    });
    return this.toEntityOrNull(row);
  }

  async findByIds(
    organizationId: string,
    ids: string[],
  ): Promise<ScheduledService[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.scheduledService.findMany({
      where: { organizationId, id: { in: ids } },
      include: FULL_INCLUDE,
    });
    return this.toEntities(rows);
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
    return this.toEntities(rows);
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
    return this.toEntity(row);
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
    return this.toEntities(rows);
  }

  async findForDriverAwaitingDisposal(
    scope: DriverServiceScope,
    before: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: {
        AND: [
          driverScopeWhere(scope),
          { serviceDate: { lt: before } },
          {
            OR: [
              { status: 'PENDIENTE_INGRESO' },
              {
                status: 'EJECUTADO',
                disposalTripEntries: {
                  some: { trip: { status: 'EN_PLANTA' } },
                },
              },
            ],
          },
        ],
      },
      orderBy: [{ serviceDate: 'asc' }, { createdAt: 'asc' }],
      include: FULL_INCLUDE,
    });
    return this.toEntities(rows);
  }

  async findDriverUpcomingAdHoc(
    scope: DriverServiceScope,
    from: Date,
  ): Promise<ScheduledService[]> {
    const rows = await this.prisma.scheduledService.findMany({
      where: {
        organizationId: scope.organizationId,
        OR: [
          { driverId: scope.driverId },
          ...(scope.vehicleIds.length > 0
            ? [{ vehicleId: { in: scope.vehicleIds } }]
            : []),
        ],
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
    return this.toEntities(rows);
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
    return { items: await this.toEntities(rows), total };
  }

  async advanceStatus(
    id: string,
    from: ScheduledServiceStatus,
    to: ScheduledServiceStatus,
    at: Date,
    driverId?: string,
    vehicleIds?: string[],
  ): Promise<ScheduledService | null> {
    const timestamp = STAGE_TIMESTAMP[to];
    const { count } = await this.prisma.scheduledService.updateMany({
      where: {
        id,
        status: from,
        ...(driverId
          ? {
              OR: [
                { driverId },
                { driverId: null },
                ...(vehicleIds && vehicleIds.length > 0
                  ? [{ vehicleId: { in: vehicleIds } }]
                  : []),
              ],
            }
          : {}),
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
        photos: input.photos,
      });
      const row = await tx.scheduledService.findUniqueOrThrow({
        where: { id: input.id },
        include: FULL_INCLUDE,
      });
      return this.toEntity(row);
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
    return this.toEntity(row);
  }

  async updateService(
    id: string,
    data: ScheduledServiceUpdateData,
    reschedule?: FixedRouteReschedule,
  ): Promise<ScheduledService> {
    const { crew, wasteTypeIds, ...fields } = data;
    const transaction = this.prisma.$transaction(async (tx) => {
      if (reschedule) {
        await lockFixedRouteStop(tx, reschedule.fixedRouteStopId);
        await lockAndVerifyForReschedule(tx, id, reschedule);
        await applyFixedRouteReschedule(tx, id, reschedule);
      }
      const { count } = await tx.scheduledService.updateMany({
        where: {
          id,
          status: { in: EDITABLE_STATUSES },
          ...(reschedule ? { serviceDate: reschedule.fromDate } : {}),
        },
        data: fields,
      });
      if (count === 0) throw new ScheduledServiceLockedError();
      if (wasteTypeIds) {
        const owner = await tx.scheduledService.findUniqueOrThrow({
          where: { id },
          select: { organizationId: true },
        });
        await replaceWasteTypes(tx, id, owner.organizationId, wasteTypeIds);
      }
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
    let row: PrismaScheduledServiceWithResult;
    try {
      row = await transaction;
    } catch (error) {
      if (reschedule && isUniqueViolation(error)) {
        throw new FixedRouteRescheduleConflictError();
      }
      throw error;
    }
    return this.toEntity(row);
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
    return this.toEntities(rows);
  }
}
