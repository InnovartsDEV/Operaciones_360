import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  ClientRecurringDelivery,
  ClientRecurringDeliveryAction,
  ClientRecurringDeliveryStatus,
  WeekdayCode,
} from '@repo/shared';
import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import { PrismaService } from '../../../prisma/prisma.service';
import { parseServiceDate } from '../domain/parse-service-date';

export type ClientRecurringDeliveryWasteInput = {
  wasteTypeId: string;
  quantity: number;
  measurementUnitId: string;
};

export type CreateClientRecurringRouteInput = {
  organizationId: string;
  clientId: string;
  referenceWasteRequestId: string;
  name: string;
  weekdays: WeekdayCode[];
  time: string;
  startDate: string;
  endDate: string;
  vehicleId: string;
  driverId: string;
  address: string | null;
  wastes: ClientRecurringDeliveryWasteInput[];
};

const ROUTE_INCLUDE = {
  stops: { include: { wasteTypes: true } },
} satisfies Prisma.FixedRouteInclude;

type RouteRow = Prisma.FixedRouteGetPayload<{ include: typeof ROUTE_INCLUDE }>;

const FUTURE_OPEN_STATUSES = ['PROGRAMADO', 'CONFIRMADO'] as const;

function isoDate(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

@Injectable()
export class ClientRecurringDeliveriesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    input: CreateClientRecurringRouteInput,
  ): Promise<{ id: string; vehiclePlate: string; driverName: string }> {
    const [vehicle, driver] = await Promise.all([
      this.prisma.vehicle.findFirst({
        where: {
          id: input.vehicleId,
          organizationId: input.organizationId,
          clientId: input.clientId,
          deletedAt: null,
          isActive: true,
        },
        select: { id: true, plate: true },
      }),
      this.prisma.drivers.findFirst({
        where: {
          id: input.driverId,
          organizationId: input.organizationId,
          clientId: input.clientId,
          deletedAt: null,
          isActive: true,
        },
        select: { id: true, name: true },
      }),
    ]);
    if (!vehicle) {
      throw new BadRequestException(
        'El vehículo no pertenece a la flota activa del cliente.',
      );
    }
    if (!driver) {
      throw new BadRequestException(
        'El conductor no pertenece a la flota activa del cliente.',
      );
    }
    const route = await this.prisma.fixedRoute.create({
      data: {
        organizationId: input.organizationId,
        vehicleId: vehicle.id,
        driverId: driver.id,
        clientId: input.clientId,
        referenceWasteRequestId: input.referenceWasteRequestId,
        pickupTime: input.time,
        name: input.name,
        weekdays: input.weekdays,
        startDate: parseServiceDate(input.startDate),
        endDate: parseServiceDate(input.endDate),
        stops: {
          create: {
            clientId: input.clientId,
            address: input.address,
            order: 0,
            wasteTypes: {
              create: input.wastes.map((waste) => ({
                organizationId: input.organizationId,
                wasteTypeId: waste.wasteTypeId,
                declaredQuantity: waste.quantity,
                measurementUnitId: waste.measurementUnitId,
              })),
            },
          },
        },
      },
      select: { id: true },
    });
    return {
      id: route.id,
      vehiclePlate: vehicle.plate,
      driverName: driver.name,
    };
  }

  async list(
    organizationId: string,
    clientId: string,
  ): Promise<ClientRecurringDelivery[]> {
    const routes = await this.prisma.fixedRoute.findMany({
      where: { organizationId, clientId, deletedAt: null },
      include: ROUTE_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return this.toSummaries(routes);
  }

  async applyAction(
    organizationId: string,
    clientId: string,
    routeId: string,
    action: ClientRecurringDeliveryAction['action'],
  ): Promise<ClientRecurringDelivery> {
    const route = await this.prisma.fixedRoute.findFirst({
      where: { id: routeId, organizationId, clientId, deletedAt: null },
      include: ROUTE_INCLUDE,
    });
    if (!route) {
      throw new NotFoundException('Entrega recurrente no encontrada.');
    }
    const today = bogotaTodayDate();
    const finished = !!route.endDate && route.endDate < today;
    const futureOpen = {
      organizationId,
      fixedRouteId: route.id,
      serviceDate: { gt: today },
      status: { in: [...FUTURE_OPEN_STATUSES] },
    };

    if (action === 'REANUDAR') {
      if (finished) {
        throw new BadRequestException(
          'La entrega recurrente ya terminó y no se puede reanudar.',
        );
      }
      await this.prisma.fixedRoute.update({
        where: { id: route.id },
        data: { isActive: true },
      });
    } else if (action === 'PAUSAR') {
      await this.prisma.$transaction([
        this.prisma.fixedRoute.update({
          where: { id: route.id },
          data: { isActive: false },
        }),
        this.prisma.scheduledService.deleteMany({ where: futureOpen }),
      ]);
    } else {
      const yesterday = new Date(today);
      yesterday.setUTCDate(yesterday.getUTCDate() - 1);
      await this.prisma.$transaction([
        this.prisma.fixedRoute.update({
          where: { id: route.id },
          data: { endDate: finished ? route.endDate : yesterday },
        }),
        this.prisma.scheduledService.updateMany({
          where: futureOpen,
          data: { status: 'CANCELADO' },
        }),
      ]);
    }

    const rows = await this.list(organizationId, clientId);
    return rows.find((row) => row.id === route.id) as ClientRecurringDelivery;
  }

  private async toSummaries(
    routes: RouteRow[],
  ): Promise<ClientRecurringDelivery[]> {
    if (routes.length === 0) return [];
    const wasteIds = new Set<string>();
    const unitIds = new Set<string>();
    for (const route of routes) {
      for (const stop of route.stops) {
        for (const waste of stop.wasteTypes) {
          wasteIds.add(waste.wasteTypeId);
          if (waste.measurementUnitId) unitIds.add(waste.measurementUnitId);
        }
      }
    }
    const [vehicles, drivers, wasteTypes, units] = await Promise.all([
      this.prisma.vehicle.findMany({
        where: { id: { in: routes.map((route) => route.vehicleId) } },
        select: { id: true, plate: true },
      }),
      this.prisma.drivers.findMany({
        where: { id: { in: routes.map((route) => route.driverId) } },
        select: { id: true, name: true },
      }),
      this.prisma.tipoResiduo.findMany({
        where: { id: { in: [...wasteIds] } },
        select: { id: true, name: true },
      }),
      unitIds.size > 0
        ? this.prisma.parameter.findMany({
            where: { id: { in: [...unitIds] } },
            select: { id: true, name: true },
          })
        : Promise.resolve([] as { id: string; name: string }[]),
    ]);
    const plates = new Map(vehicles.map((v) => [v.id, v.plate]));
    const driverNames = new Map(drivers.map((d) => [d.id, d.name]));
    const wasteNames = new Map(wasteTypes.map((w) => [w.id, w.name]));
    const unitNames = new Map(units.map((u) => [u.id, u.name]));
    const today = bogotaTodayDate();

    return routes.map((route) => {
      let status: ClientRecurringDeliveryStatus = 'ACTIVA';
      if (route.endDate && route.endDate < today) status = 'TERMINADA';
      else if (!route.isActive) status = 'PAUSADA';
      return {
        id: route.id,
        referenceWasteRequestId: route.referenceWasteRequestId,
        referenceFolio: null,
        weekdays: route.weekdays as WeekdayCode[],
        time: route.pickupTime,
        startDate: isoDate(route.startDate),
        endDate: isoDate(route.endDate),
        vehiclePlate: plates.get(route.vehicleId) ?? null,
        driverName: driverNames.get(route.driverId) ?? null,
        status,
        wastes: route.stops.flatMap((stop) =>
          stop.wasteTypes.map((waste) => ({
            wasteTypeName: wasteNames.get(waste.wasteTypeId) ?? '',
            quantity:
              waste.declaredQuantity === null
                ? null
                : Number(waste.declaredQuantity),
            unitName: waste.measurementUnitId
              ? (unitNames.get(waste.measurementUnitId) ?? null)
              : null,
          })),
        ),
      };
    });
  }
}
