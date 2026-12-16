import { unlink } from 'fs/promises';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  VEHICLE_TECHNICAL_SHEET_FIELDS,
  saveVehicleTechnicalSheetSchema,
  type VehicleTechnicalSheetField,
  type VehicleTechnicalSheetValues,
  type VehicleTechnicalSheetView,
} from '@repo/shared';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  FileStorageService,
} from '../../../../common/storage/file-storage.service';
import { safeFileName } from '../../../../common/http/content-disposition';
import type { Vehicle } from '../domain/entities/vehicle.entity';
import type {
  StoredVehicleRegistrationCard,
  VehicleTechnicalSheet,
} from '../domain/entities/vehicle-technical-sheet.entity';
import {
  VEHICLE_REPOSITORY,
  type VehicleRepositoryPort,
} from '../domain/ports/vehicle.repository.port';
import {
  VEHICLE_TECHNICAL_SHEET_REPOSITORY,
  type VehicleTechnicalSheetRepositoryPort,
} from '../domain/ports/vehicle-technical-sheet.repository.port';
import type { VehicleDocumentFile } from './vehicle-documents.service';

export interface SaveVehicleTechnicalSheetInput {
  vehicleId: string;
  organizationId: string;
  userId: string | null;
  data: unknown;
  card: Express.Multer.File | undefined;
}

const VEHICLE_NOT_FOUND_MESSAGE = 'Vehículo no encontrado.';
const CLIENT_VEHICLE_MESSAGE =
  'La hoja de vida solo aplica a vehículos propios de la empresa.';
const DEFAULT_CARD_FILE_NAME = 'Tarjeta de propiedad';

function parseData(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw ?? {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new BadRequestException(
      'Los datos de la hoja de vida no son válidos.',
    );
  }
}

@Injectable()
export class VehicleTechnicalSheetService {
  constructor(
    @Inject(VEHICLE_REPOSITORY)
    private readonly vehicleRepository: VehicleRepositoryPort,
    @Inject(VEHICLE_TECHNICAL_SHEET_REPOSITORY)
    private readonly sheetRepository: VehicleTechnicalSheetRepositoryPort,
    private readonly fileStorage: FileStorageService,
  ) {}

  async find(
    vehicleId: string,
    organizationId: string,
  ): Promise<VehicleTechnicalSheetView | null> {
    await this.findOwned(vehicleId, organizationId);
    const sheet = await this.sheetRepository.findByVehicle(vehicleId);
    return sheet ? this.toView(sheet) : null;
  }

  async save(
    input: SaveVehicleTechnicalSheetInput,
  ): Promise<VehicleTechnicalSheetView> {
    const { card } = input;
    let previousCard: StoredVehicleRegistrationCard | null;
    let sheet: VehicleTechnicalSheet;
    try {
      if (card && !ALLOWED_DOCUMENT_MIME_TYPES.includes(card.mimetype)) {
        throw new BadRequestException(
          'La tarjeta de propiedad debe ser un archivo PDF, JPG o PNG.',
        );
      }
      const parsed = saveVehicleTechnicalSheetSchema.safeParse(
        parseData(input.data),
      );
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        throw new BadRequestException(
          issue.path.length
            ? `${issue.path.join('.')}: ${issue.message}`
            : issue.message,
        );
      }
      const vehicle = await this.findOwned(
        input.vehicleId,
        input.organizationId,
      );
      this.assertCompanyVehicle(vehicle);
      const { extractedByOcr, ...fields } = parsed.data;
      const change = await this.sheetRepository.upsert({
        organizationId: input.organizationId,
        vehicleId: input.vehicleId,
        values: this.toValues(fields),
        extractedByOcr,
        updatedByUserId: input.userId,
        card: card
          ? {
              storagePath: card.filename,
              fileName: safeFileName(card.originalname),
              mimeType: card.mimetype,
              uploadedAt: new Date(),
            }
          : null,
      });
      previousCard = change.previousCard;
      sheet = change.sheet;
    } catch (error) {
      if (card?.path) await unlink(card.path).catch(() => undefined);
      throw error;
    }
    if (previousCard && previousCard.storagePath !== card?.filename) {
      await this.deleteStoredFile(previousCard.storagePath);
    }
    return this.toView(sheet);
  }

  async removeCard(
    vehicleId: string,
    organizationId: string,
    userId: string | null,
  ): Promise<VehicleTechnicalSheetView> {
    await this.findOwned(vehicleId, organizationId);
    const change = await this.sheetRepository.clearCard(vehicleId, userId);
    if (!change?.previousCard) {
      throw new NotFoundException('La hoja de vida no tiene tarjeta adjunta.');
    }
    await this.deleteStoredFile(change.previousCard.storagePath);
    return this.toView(change.sheet);
  }

  async resolveCard(
    vehicleId: string,
    organizationId: string,
  ): Promise<VehicleDocumentFile> {
    await this.findOwned(vehicleId, organizationId);
    const sheet = await this.sheetRepository.findByVehicle(vehicleId);
    if (!sheet?.card) {
      throw new NotFoundException('La hoja de vida no tiene tarjeta adjunta.');
    }
    return {
      absolutePath: this.fileStorage.resolvePath(sheet.card.storagePath),
      mimeType: sheet.card.mimeType,
      fileName: sheet.card.fileName || DEFAULT_CARD_FILE_NAME,
    };
  }

  private toValues(
    fields: Partial<Record<VehicleTechnicalSheetField, unknown>>,
  ): VehicleTechnicalSheetValues {
    return Object.fromEntries(
      VEHICLE_TECHNICAL_SHEET_FIELDS.map((field) => [
        field,
        fields[field] ?? null,
      ]),
    ) as VehicleTechnicalSheetValues;
  }

  private toView(sheet: VehicleTechnicalSheet): VehicleTechnicalSheetView {
    const {
      card,
      organizationId: _organizationId,
      createdAt,
      updatedAt,
      ...rest
    } = sheet;
    return {
      ...rest,
      card: card
        ? {
            fileName: card.fileName,
            mimeType: card.mimeType,
            uploadedAt: card.uploadedAt.toISOString(),
          }
        : null,
      createdAt: createdAt.toISOString(),
      updatedAt: updatedAt.toISOString(),
    };
  }

  private async findOwned(
    vehicleId: string,
    organizationId: string,
  ): Promise<Vehicle> {
    const vehicle = await this.vehicleRepository.findById(vehicleId);
    if (!vehicle || vehicle.organizationId !== organizationId) {
      throw new NotFoundException(VEHICLE_NOT_FOUND_MESSAGE);
    }
    return vehicle;
  }

  private assertCompanyVehicle(vehicle: Vehicle): void {
    if (vehicle.clientId) {
      throw new BadRequestException(CLIENT_VEHICLE_MESSAGE);
    }
  }

  private async deleteStoredFile(storagePath: string): Promise<void> {
    await unlink(this.fileStorage.resolvePath(storagePath)).catch(
      () => undefined,
    );
  }
}
