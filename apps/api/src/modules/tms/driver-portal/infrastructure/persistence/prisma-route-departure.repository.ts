import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  Prisma,
  RouteTemplateRun as PrismaRouteDeparture,
} from '@prisma/client';
import { departureChecklistError } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { getOrganizationSettings } from '../../../../../lib/organization-settings';
import {
  RouteDepartureAlreadyExistsError,
  type RouteDeparture,
  type RouteDepartureChecklist,
  type RouteDepartureCrewSnapshot,
  type RouteDepartureRepositoryPort,
  type StartRouteDepartureInput,
} from '../../domain/ports/route-departure.repository.port';

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: string }).code === 'P2002'
  );
}

function toCrew(raw: unknown): RouteDepartureCrewSnapshot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' && item !== null,
    )
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : '',
      name: typeof item.name === 'string' ? item.name : '',
      documentNumber:
        typeof item.documentNumber === 'string' ? item.documentNumber : '',
      role: typeof item.role === 'string' ? item.role : null,
    }));
}

function toChecklist(raw: unknown): RouteDepartureChecklist {
  const source =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return Object.fromEntries(
    Object.entries(source).filter(
      (entry): entry is [string, boolean] => typeof entry[1] === 'boolean',
    ),
  );
}

function toRouteDeparture(row: PrismaRouteDeparture): RouteDeparture {
  return {
    id: row.id,
    organizationId: row.organizationId,
    fixedRouteId: row.fixedRouteId,
    vehicleId: row.vehicleId,
    driverId: row.driverId,
    serviceDate: row.serviceDate,
    departedAt: row.departedAt,
    lat: row.lat,
    lng: row.lng,
    crew: toCrew(row.crew),
    checklist: toChecklist(row.checklist),
    createdAt: row.createdAt,
  };
}

@Injectable()
export class PrismaRouteDepartureRepository implements RouteDepartureRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findForRoutesOnDate(
    fixedRouteIds: string[],
    serviceDate: Date,
  ): Promise<RouteDeparture[]> {
    if (fixedRouteIds.length === 0) return [];
    const rows = await this.prisma.routeTemplateRun.findMany({
      where: { fixedRouteId: { in: fixedRouteIds }, serviceDate },
    });
    return rows.map(toRouteDeparture);
  }

  async startRoute(input: StartRouteDepartureInput): Promise<RouteDeparture> {
    const driverApp = await getOrganizationSettings(
      this.prisma,
      input.organizationId,
      'DRIVER_APP',
    );
    const checklistError = departureChecklistError(
      input.checklist,
      driverApp.checklist,
    );
    if (checklistError) throw new BadRequestException(checklistError);
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.routeTemplateRun.create({
          data: {
            organizationId: input.organizationId,
            fixedRouteId: input.fixedRouteId,
            vehicleId: input.vehicleId,
            driverId: input.driverId,
            serviceDate: input.serviceDate,
            departedAt: input.departedAt,
            lat: input.lat,
            lng: input.lng,
            crew: input.crew as unknown as Prisma.InputJsonValue,
            checklist: input.checklist as unknown as Prisma.InputJsonValue,
          },
        });
        if (input.registerVehicleDeparture) {
          await tx.vehicleDeparture.createMany({
            data: [
              {
                organizationId: input.organizationId,
                vehicleId: input.vehicleId,
                driverId: input.driverId,
                serviceDate: input.serviceDate,
                departedAt: input.departedAt,
                lat: input.lat,
                lng: input.lng,
                checklist: input.checklist as unknown as Prisma.InputJsonValue,
                source: 'RUTA_FIJA',
              },
            ],
            skipDuplicates: true,
          });
        }
        if (input.serviceIdsToConfirm.length > 0) {
          await tx.tripStop.updateMany({
            where: {
              id: { in: input.serviceIdsToConfirm },
              organizationId: input.organizationId,
              fixedRouteId: input.fixedRouteId,
              serviceDate: input.serviceDate,
              sourceType: 'FIXED_ROUTE',
              status: 'PROGRAMADO',
            },
            data: { status: 'CONFIRMADO', confirmedAt: input.departedAt },
          });
        }
        return created;
      });
      return toRouteDeparture(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new RouteDepartureAlreadyExistsError();
      }
      throw error;
    }
  }
}
