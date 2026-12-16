import { Injectable } from '@nestjs/common';
import type { VehicleTechnicalSheet as VehicleTechnicalSheetRow } from '@prisma/client';
import type { VehicleTechnicalSheetValues } from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import type {
  StoredVehicleRegistrationCard,
  VehicleTechnicalSheet,
} from '../../domain/entities/vehicle-technical-sheet.entity';
import type {
  UpsertVehicleTechnicalSheetInput,
  VehicleTechnicalSheetChange,
  VehicleTechnicalSheetRepositoryPort,
} from '../../domain/ports/vehicle-technical-sheet.repository.port';

function toDateOnly(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

function fromDateOnly(value: string | null): Date | null {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function toCard(
  row: VehicleTechnicalSheetRow,
): StoredVehicleRegistrationCard | null {
  if (!row.cardStoragePath) return null;
  return {
    storagePath: row.cardStoragePath,
    fileName: row.cardFileName ?? row.cardStoragePath,
    mimeType: row.cardMimeType ?? 'application/octet-stream',
    uploadedAt: row.cardUploadedAt ?? row.updatedAt,
  };
}

function toEntity(row: VehicleTechnicalSheetRow): VehicleTechnicalSheet {
  return {
    id: row.id,
    organizationId: row.organizationId,
    vehicleId: row.vehicleId,
    licenseNumber: row.licenseNumber,
    plate: row.plate,
    brand: row.brand,
    line: row.line,
    modelYear: row.modelYear,
    engineDisplacementCc: row.engineDisplacementCc,
    color: row.color,
    serviceType: row.serviceType,
    vehicleClass: row.vehicleClass,
    bodyType: row.bodyType,
    fuelType: row.fuelType,
    capacity: row.capacity,
    engineNumber: row.engineNumber,
    vin: row.vin,
    serialNumber: row.serialNumber,
    chassisNumber: row.chassisNumber,
    powerHp: row.powerHp,
    doors: row.doors,
    ownerName: row.ownerName,
    ownerIdentification: row.ownerIdentification,
    registrationDate: toDateOnly(row.registrationDate),
    issueDate: toDateOnly(row.issueDate),
    transitAuthority: row.transitAuthority,
    card: toCard(row),
    extractedByOcr: row.extractedByOcr,
    updatedByUserId: row.updatedByUserId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toColumns(values: VehicleTechnicalSheetValues) {
  return {
    ...values,
    registrationDate: fromDateOnly(values.registrationDate),
    issueDate: fromDateOnly(values.issueDate),
  };
}

@Injectable()
export class PrismaVehicleTechnicalSheetRepository implements VehicleTechnicalSheetRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async findByVehicle(
    vehicleId: string,
  ): Promise<VehicleTechnicalSheet | null> {
    const row = await this.prisma.vehicleTechnicalSheet.findUnique({
      where: { vehicleId },
    });
    return row ? toEntity(row) : null;
  }

  async upsert(
    input: UpsertVehicleTechnicalSheetInput,
  ): Promise<VehicleTechnicalSheetChange> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.vehicleTechnicalSheet.findUnique({
        where: { vehicleId: input.vehicleId },
      });
      const cardColumns = input.card
        ? {
            cardStoragePath: input.card.storagePath,
            cardFileName: input.card.fileName,
            cardMimeType: input.card.mimeType,
            cardUploadedAt: input.card.uploadedAt,
          }
        : {};
      const data = {
        ...toColumns(input.values),
        ...cardColumns,
        extractedByOcr: input.extractedByOcr,
        updatedByUserId: input.updatedByUserId,
      };
      const row = await tx.vehicleTechnicalSheet.upsert({
        where: { vehicleId: input.vehicleId },
        create: {
          ...data,
          organizationId: input.organizationId,
          vehicleId: input.vehicleId,
        },
        update: data,
      });
      return {
        sheet: toEntity(row),
        previousCard: input.card && existing ? toCard(existing) : null,
      };
    });
  }

  async clearCard(
    vehicleId: string,
    updatedByUserId: string | null,
  ): Promise<VehicleTechnicalSheetChange | null> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.vehicleTechnicalSheet.findUnique({
        where: { vehicleId },
      });
      if (!existing) return null;
      const row = await tx.vehicleTechnicalSheet.update({
        where: { vehicleId },
        data: {
          cardStoragePath: null,
          cardFileName: null,
          cardMimeType: null,
          cardUploadedAt: null,
          updatedByUserId,
        },
      });
      return { sheet: toEntity(row), previousCard: toCard(existing) };
    });
  }
}
