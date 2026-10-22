import { Injectable } from '@nestjs/common';
import type { Prisma, Vehicle as PrismaVehicle } from '@prisma/client';
import type {
  CreateVehicle,
  UpdateVehicle,
  VehicleDocumentType,
} from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Vehicle } from '../../domain/entities/vehicle.entity';
import type {
  VehicleDocumentChange,
  VehicleRepositoryPort,
} from '../../domain/ports/vehicle.repository.port';
import {
  parseStoredVehicleDocuments,
  type StoredVehicleDocument,
  type StoredVehicleDocuments,
} from '../../domain/vehicle-documents';

function toVehicle(row: PrismaVehicle): Vehicle {
  return {
    id: row.id,
    organizationId: row.organizationId,
    plate: row.plate,
    name: row.name,
    vehicleTypeId: row.vehicleTypeId,
    isActive: row.isActive,
    requiresExitWeighing: row.requiresExitWeighing,
    tareWeight: row.tareWeight === null ? null : Number(row.tareWeight),
    documents: parseStoredVehicleDocuments(row.documents),
    deletedAt: row.deletedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

@Injectable()
export class PrismaVehicleRepository implements VehicleRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async create(organizationId: string, dto: CreateVehicle): Promise<Vehicle> {
    const row = await this.prisma.vehicle.create({
      data: {
        organizationId,
        plate: dto.plate,
        name: dto.name ?? null,
        vehicleTypeId: dto.vehicleTypeId ?? null,
        requiresExitWeighing: dto.requiresExitWeighing ?? true,
        tareWeight: dto.tareWeight ?? null,
      },
    });
    return toVehicle(row);
  }

  async findAll(organizationId: string): Promise<Vehicle[]> {
    const rows = await this.prisma.vehicle.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toVehicle);
  }

  async findById(id: string): Promise<Vehicle | null> {
    const row = await this.prisma.vehicle.findUnique({
      where: { id, deletedAt: null },
    });
    return row ? toVehicle(row) : null;
  }

  async findByPlate(
    organizationId: string,
    plate: string,
  ): Promise<Vehicle | null> {
    const row = await this.prisma.vehicle.findFirst({
      where: { organizationId, plate, deletedAt: null },
    });
    return row ? toVehicle(row) : null;
  }

  async update(id: string, dto: UpdateVehicle): Promise<Vehicle> {
    const row = await this.prisma.vehicle.update({
      where: { id },
      data: {
        plate: dto.plate,
        name: dto.name,
        vehicleTypeId: dto.vehicleTypeId,
        requiresExitWeighing: dto.requiresExitWeighing,
        tareWeight: dto.tareWeight,
      },
    });
    return toVehicle(row);
  }

  async setActive(id: string, isActive: boolean): Promise<Vehicle> {
    const row = await this.prisma.vehicle.update({
      where: { id },
      data: { isActive },
    });
    return toVehicle(row);
  }

  async remove(id: string): Promise<Vehicle> {
    const row = await this.prisma.vehicle.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return toVehicle(row);
  }

  setDocument(
    id: string,
    type: VehicleDocumentType,
    document: StoredVehicleDocument,
  ): Promise<VehicleDocumentChange | null> {
    return this.changeDocuments(id, type, (current) => ({
      ...current,
      [type]: document,
    }));
  }

  removeDocument(
    id: string,
    type: VehicleDocumentType,
  ): Promise<VehicleDocumentChange | null> {
    return this.changeDocuments(id, type, (current) => {
      const next = { ...current };
      delete next[type];
      return next;
    });
  }

  private changeDocuments(
    id: string,
    type: VehicleDocumentType,
    change: (current: StoredVehicleDocuments) => StoredVehicleDocuments,
  ): Promise<VehicleDocumentChange | null> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ documents: unknown }[]>`
        SELECT documents FROM vehicles
        WHERE id = ${id}::uuid AND deleted_at IS NULL
        FOR UPDATE`;
      if (locked.length === 0) return null;
      const current = parseStoredVehicleDocuments(locked[0].documents);
      const row = await tx.vehicle.update({
        where: { id },
        data: {
          documents: change(current) as unknown as Prisma.InputJsonValue,
        },
      });
      return { vehicle: toVehicle(row), previous: current[type] ?? null };
    });
  }
}
