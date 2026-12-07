import { Injectable } from '@nestjs/common';
import type {
  Prisma,
  VehicleDeparture as PrismaVehicleDeparture,
} from '@prisma/client';
import { DEPARTURE_CHECKLIST_KEYS } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import type { RouteDepartureChecklist } from '../../domain/ports/route-departure.repository.port';
import {
  VehicleDepartureAlreadyExistsError,
  type CreateVehicleDepartureInput,
  type VehicleDeparture,
  type VehicleDepartureRepositoryPort,
} from '../../domain/ports/vehicle-departure.repository.port';

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: string }).code === 'P2002'
  );
}

export function toDepartureChecklist(raw: unknown): RouteDepartureChecklist {
  const source =
    typeof raw === 'object' && raw !== null
      ? (raw as Record<string, unknown>)
      : {};
  return Object.fromEntries(
    DEPARTURE_CHECKLIST_KEYS.map((key) => [key, source[key] === true]),
  ) as RouteDepartureChecklist;
}

function toVehicleDeparture(row: PrismaVehicleDeparture): VehicleDeparture {
  return {
    id: row.id,
    organizationId: row.organizationId,
    vehicleId: row.vehicleId,
    driverId: row.driverId,
    serviceDate: row.serviceDate,
    departedAt: row.departedAt,
    lat: row.lat,
    lng: row.lng,
    checklist: toDepartureChecklist(row.checklist),
    source: row.source,
    createdAt: row.createdAt,
  };
}

@Injectable()
export class PrismaVehicleDepartureRepository implements VehicleDepartureRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findForVehiclesOnDate(
    vehicleIds: string[],
    serviceDate: Date,
  ): Promise<VehicleDeparture[]> {
    if (vehicleIds.length === 0) return [];
    const rows = await this.prisma.vehicleDeparture.findMany({
      where: { vehicleId: { in: vehicleIds }, serviceDate },
    });
    return rows.map(toVehicleDeparture);
  }

  async create(input: CreateVehicleDepartureInput): Promise<VehicleDeparture> {
    try {
      const row = await this.prisma.vehicleDeparture.create({
        data: {
          organizationId: input.organizationId,
          vehicleId: input.vehicleId,
          driverId: input.driverId,
          serviceDate: input.serviceDate,
          departedAt: input.departedAt,
          lat: input.lat,
          lng: input.lng,
          checklist: input.checklist as unknown as Prisma.InputJsonValue,
          source: input.source,
        },
      });
      return toVehicleDeparture(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new VehicleDepartureAlreadyExistsError();
      }
      throw error;
    }
  }
}
