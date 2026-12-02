import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  CreateVehicle,
  FleetOwnerFilter,
  FleetSettings,
  UpdateVehicle,
  VehicleDocumentType,
} from '@repo/shared';
import { DEFAULT_FLEET_SETTINGS } from '@repo/shared';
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
} from '../../domain/vehicle-documents';

const documentSelect = {
  type: true,
  storagePath: true,
  fileName: true,
  mimeType: true,
  expiresAt: true,
  uploadedAt: true,
  uploadedBy: true,
  uploadedByUserId: true,
} satisfies Prisma.ResourceDocumentSelect;

type DocumentRow = Prisma.ResourceDocumentGetPayload<{
  select: typeof documentSelect;
}>;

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
  documents: { select: documentSelect },
} satisfies Prisma.VehicleInclude;

type VehicleRow = Prisma.VehicleGetPayload<{ include: typeof vehicleInclude }>;

function toNumber(value: { toString(): string } | null) {
  return value === null ? null : Number(value);
}

function toStoredDocument(row: DocumentRow): StoredVehicleDocument {
  return {
    storagePath: row.storagePath,
    fileName: row.fileName,
    mimeType: row.mimeType,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString().slice(0, 10) : '',
    uploadedAt: row.uploadedAt ? row.uploadedAt.toISOString() : '',
    uploadedBy: row.uploadedBy,
    uploadedByUserId: row.uploadedByUserId,
  };
}

function toStoredDocuments(rows: DocumentRow[]) {
  return parseStoredVehicleDocuments(
    Object.fromEntries(rows.map((row) => [row.type, toStoredDocument(row)])),
  );
}

function toVehicle(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    organizationId: row.organizationId,
    clientId: row.clientId,
    plate: row.plate,
    internalCode: row.internalCode,
    usageUnit: row.usageUnit,
    capacityKg: toNumber(row.capacityKg),
    capacityM3: toNumber(row.capacityM3),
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
    documents: toStoredDocuments(row.documents),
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
        plate: dto.plate ?? null,
        internalCode: dto.internalCode || null,
        usageUnit: dto.usageUnit ?? 'KILOMETERS',
        capacityKg: dto.capacityKg ?? null,
        capacityM3: dto.capacityM3 ?? null,
        name: dto.name ?? null,
        codigoRunt: dto.codigoRunt ?? null,
        vehicleTypeId: dto.vehicleTypeId ?? null,
        axleConfigurationId: dto.axleConfigurationId ?? null,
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
    return this.prisma.axleConfiguration.findFirst({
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

  async findFleetSettings(organizationId: string): Promise<FleetSettings> {
    const row = await this.prisma.organizationFleetSettings.findUnique({
      where: { organizationId },
      select: {
        requiresPlate: true,
        requiresAxleConfiguration: true,
        requiresTareWeight: true,
      },
    });
    return row ?? { ...DEFAULT_FLEET_SETTINGS };
  }

  async update(id: string, dto: UpdateVehicle): Promise<Vehicle> {
    const row = await this.prisma.vehicle.update({
      where: { id },
      data: {
        plate: dto.plate,
        internalCode:
          dto.internalCode === undefined ? undefined : dto.internalCode || null,
        usageUnit: dto.usageUnit,
        capacityKg: dto.capacityKg,
        capacityM3: dto.capacityM3,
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
    return this.changeDocument(id, type, async (tx, organizationId) => {
      const data = {
        storagePath: document.storagePath,
        fileName: document.fileName,
        mimeType: document.mimeType,
        expiresAt: new Date(`${document.expiresAt}T00:00:00.000Z`),
        uploadedAt: document.uploadedAt ? new Date(document.uploadedAt) : null,
        uploadedBy: document.uploadedBy,
        uploadedByUserId: document.uploadedByUserId,
      };
      await tx.resourceDocument.upsert({
        where: { vehicleId_type: { vehicleId: id, type } },
        create: { organizationId, vehicleId: id, type, ...data },
        update: data,
      });
    });
  }

  removeDocument(
    id: string,
    type: VehicleDocumentType,
  ): Promise<VehicleDocumentChange | null> {
    return this.changeDocument(id, type, async (tx) => {
      await tx.resourceDocument.deleteMany({ where: { vehicleId: id, type } });
    });
  }

  private changeDocument(
    id: string,
    type: VehicleDocumentType,
    change: (
      tx: Prisma.TransactionClient,
      organizationId: string,
    ) => Promise<void>,
  ): Promise<VehicleDocumentChange | null> {
    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ organization_id: string }[]>`
        SELECT organization_id FROM vehicles
        WHERE id = ${id}::uuid AND deleted_at IS NULL
        FOR UPDATE`;
      if (locked.length === 0) return null;
      const current = await tx.resourceDocument.findMany({
        where: { vehicleId: id },
        select: documentSelect,
      });
      await change(tx, locked[0].organization_id);
      const row = await tx.vehicle.findUniqueOrThrow({
        where: { id },
        include: vehicleInclude,
      });
      return {
        vehicle: toVehicle(row),
        previous: toStoredDocuments(current)[type] ?? null,
      };
    });
  }
}
