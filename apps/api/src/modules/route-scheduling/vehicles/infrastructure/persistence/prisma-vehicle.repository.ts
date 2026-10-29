import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  CreateVehicle,
  FleetOwnerFilter,
  UpdateVehicle,
  VehicleDocumentType,
} from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Vehicle } from '../../domain/entities/vehicle.entity';
import type {
  AxleConfigurationRef,
  VehicleDocumentChange,
  VehicleRepositoryPort,
} from '../../domain/ports/vehicle.repository.port';
import {
  parseStoredVehicleDocuments,
  type StoredVehicleDocument,
  type StoredVehicleDocuments,
} from '../../domain/vehicle-documents';

const vehicleInclude = {
  axleConfiguration: {
    select: {
      id: true,
      designacion: true,
      numeroEjes: true,
      pesoMaximoKg: true,
      toleranciaPositivaPct: true,
    },
  },
} satisfies Prisma.VehicleInclude;

type VehicleRow = Prisma.VehicleGetPayload<{ include: typeof vehicleInclude }>;

function toNumber(value: { toString(): string } | null) {
  return value === null ? null : Number(value);
}

function toVehicle(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    organizationId: row.organizationId,
    clientId: row.clientId,
    plate: row.plate,
    name: row.name,
    codigoRunt: row.codigoRunt,
    vehicleTypeId: row.vehicleTypeId,
    axleConfigurationId: row.axleConfigurationId,
    axleConfiguration: row.axleConfiguration
      ? {
          id: row.axleConfiguration.id,
          designacion: row.axleConfiguration.designacion,
          numeroEjes: row.axleConfiguration.numeroEjes,
          pesoMaximoKg: toNumber(row.axleConfiguration.pesoMaximoKg),
          toleranciaPositivaPct: toNumber(
            row.axleConfiguration.toleranciaPositivaPct,
          ),
        }
      : null,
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
        codigoRunt: dto.codigoRunt ?? null,
        vehicleTypeId: dto.vehicleTypeId ?? null,
        axleConfigurationId: dto.axleConfigurationId,
        requiresExitWeighing: dto.requiresExitWeighing ?? true,
        tareWeight: dto.tareWeight ?? null,
      },
      include: vehicleInclude,
    });
    return toVehicle(row);
  }

  async findAxleConfiguration(
    organizationId: string,
    axleConfigurationId: string,
  ): Promise<AxleConfigurationRef | null> {
    return this.prisma.configuracionEjes.findFirst({
      where: {
        id: axleConfigurationId,
        deletedAt: null,
        organizationId,
      },
      select: { id: true, vehicleTypeId: true },
    });
  }

  async findAll(
    organizationId: string,
    owner: FleetOwnerFilter = 'all',
  ): Promise<Vehicle[]> {
    const rows = await this.prisma.vehicle.findMany({
      where: {
        organizationId,
        deletedAt: null,
        ...(owner === 'bioger' ? { clientId: null } : {}),
        ...(owner === 'clients' ? { clientId: { not: null } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      include: vehicleInclude,
    });
    return rows.map(toVehicle);
  }

  async findById(id: string): Promise<Vehicle | null> {
    const row = await this.prisma.vehicle.findUnique({
      where: { id, deletedAt: null },
      include: vehicleInclude,
    });
    return row ? toVehicle(row) : null;
  }

  async findByPlate(
    organizationId: string,
    plate: string,
  ): Promise<Vehicle | null> {
    const row = await this.prisma.vehicle.findFirst({
      where: { organizationId, plate, deletedAt: null },
      include: vehicleInclude,
    });
    return row ? toVehicle(row) : null;
  }

  async update(id: string, dto: UpdateVehicle): Promise<Vehicle> {
    const row = await this.prisma.vehicle.update({
      where: { id },
      data: {
        plate: dto.plate,
        name: dto.name,
        codigoRunt: dto.codigoRunt,
        vehicleTypeId: dto.vehicleTypeId,
        axleConfigurationId: dto.axleConfigurationId,
        requiresExitWeighing: dto.requiresExitWeighing,
        tareWeight: dto.tareWeight,
      },
      include: vehicleInclude,
    });
    return toVehicle(row);
  }

  async setActive(id: string, isActive: boolean): Promise<Vehicle> {
    const row = await this.prisma.vehicle.update({
      where: { id },
      data: { isActive },
      include: vehicleInclude,
    });
    return toVehicle(row);
  }

  async remove(id: string): Promise<Vehicle> {
    const row = await this.prisma.vehicle.update({
      where: { id },
      data: { deletedAt: new Date() },
      include: vehicleInclude,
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
        include: vehicleInclude,
      });
      return { vehicle: toVehicle(row), previous: current[type] ?? null };
    });
  }
}
