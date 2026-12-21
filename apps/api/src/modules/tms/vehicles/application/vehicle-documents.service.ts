import { vehicleLabel } from '@repo/shared';
import { unlink } from 'fs/promises';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  DriverVehicle,
  VehicleDocumentUploader,
  VehicleDocumentView,
} from '@repo/shared';
import { uploadVehicleDocumentSchema } from '@repo/shared';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  FileStorageService,
} from '../../../../common/storage/file-storage.service';
import { safeFileName } from '../../../../common/http/content-disposition';
import type { Vehicle } from '../domain/entities/vehicle.entity';
import {
  VEHICLE_REPOSITORY,
  type VehicleRepositoryPort,
} from '../domain/ports/vehicle.repository.port';
import {
  bogotaCalendarDate,
  toVehicleDocumentViews,
  type StoredVehicleDocument,
} from '../domain/vehicle-documents';
import {
  VehicleDocumentCatalogService,
  type VehicleDocumentCatalogItem,
} from './vehicle-document-catalog.service';

export type VehicleResponse = Omit<Vehicle, 'documents'> & {
  documents: VehicleDocumentView[];
};

export interface UploadVehicleDocumentInput {
  vehicleId: string;
  organizationId: string;
  type: string;
  file: Express.Multer.File | undefined;
  expiresAt: unknown;
  uploadedBy: VehicleDocumentUploader;
  userId: string | null;
}

export interface VehicleDocumentFile {
  absolutePath: string;
  mimeType: string;
  fileName: string;
}

const VEHICLE_NOT_FOUND_MESSAGE = 'Vehículo no encontrado.';

@Injectable()
export class VehicleDocumentsService {
  constructor(
    @Inject(VEHICLE_REPOSITORY)
    private readonly vehicleRepository: VehicleRepositoryPort,
    private readonly fileStorage: FileStorageService,
    private readonly catalog: VehicleDocumentCatalogService,
  ) {}

  async toViews(
    vehicle: Vehicle,
    now: Date = new Date(),
    catalog?: VehicleDocumentCatalogItem[],
  ): Promise<VehicleDocumentView[]> {
    const items =
      catalog ?? (await this.catalog.findActive(vehicle.organizationId));
    return toVehicleDocumentViews(
      vehicle.documents,
      bogotaCalendarDate(now),
      items,
    );
  }

  async toResponse(
    vehicle: Vehicle,
    now: Date = new Date(),
    catalog?: VehicleDocumentCatalogItem[],
  ): Promise<VehicleResponse> {
    return { ...vehicle, documents: await this.toViews(vehicle, now, catalog) };
  }

  async toResponses(
    vehicles: Vehicle[],
    now: Date = new Date(),
  ): Promise<VehicleResponse[]> {
    if (vehicles.length === 0) return [];
    const catalog = await this.catalog.findActive(vehicles[0].organizationId);
    const today = bogotaCalendarDate(now);
    return vehicles.map((vehicle) => ({
      ...vehicle,
      documents: toVehicleDocumentViews(vehicle.documents, today, catalog),
    }));
  }

  async toDriverVehicle(
    vehicle: Vehicle,
    now: Date = new Date(),
  ): Promise<DriverVehicle> {
    return {
      id: vehicle.id,
      plate: vehicleLabel(vehicle),
      name: vehicle.name,
      documents: await this.toViews(vehicle, now),
    };
  }

  async findOwned(vehicleId: string, organizationId: string): Promise<Vehicle> {
    const vehicle = await this.vehicleRepository.findById(vehicleId);
    if (!vehicle || vehicle.organizationId !== organizationId) {
      throw new NotFoundException(VEHICLE_NOT_FOUND_MESSAGE);
    }
    return vehicle;
  }

  async upload(input: UploadVehicleDocumentInput): Promise<Vehicle> {
    const { file } = input;
    let previous: StoredVehicleDocument | null;
    let vehicle: Vehicle;
    try {
      if (!file) {
        throw new BadRequestException(
          'Debes adjuntar el archivo del documento.',
        );
      }
      if (!ALLOWED_DOCUMENT_MIME_TYPES.includes(file.mimetype)) {
        throw new BadRequestException(
          'El documento debe ser un archivo PDF, JPG o PNG.',
        );
      }
      const entry = await this.findCatalogEntry(
        input.organizationId,
        input.type,
        true,
      );
      if (!entry) {
        throw new BadRequestException(
          'Tipo de documento de vehículo no válido.',
        );
      }
      const expiresAt = this.parseExpiresAt(
        input.expiresAt,
        entry.requiresExpiry,
      );
      await this.findOwned(input.vehicleId, input.organizationId);
      const change = await this.vehicleRepository.setDocument(
        input.vehicleId,
        entry.code,
        {
          storagePath: file.filename,
          fileName: safeFileName(file.originalname),
          mimeType: file.mimetype,
          expiresAt,
          uploadedAt: new Date().toISOString(),
          uploadedBy: input.uploadedBy,
          uploadedByUserId: input.userId,
        },
      );
      if (!change) throw new NotFoundException(VEHICLE_NOT_FOUND_MESSAGE);
      previous = change.previous;
      vehicle = change.vehicle;
    } catch (error) {
      if (file?.path) await unlink(file.path).catch(() => undefined);
      throw error;
    }
    if (previous && previous.storagePath !== file?.filename) {
      await this.deleteStoredFile(previous.storagePath);
    }
    return vehicle;
  }

  async remove(
    vehicleId: string,
    organizationId: string,
    rawType: string,
  ): Promise<Vehicle> {
    const entry = await this.findCatalogEntry(organizationId, rawType, false);
    if (!entry) {
      throw new BadRequestException('Tipo de documento de vehículo no válido.');
    }
    const owned = await this.findOwned(vehicleId, organizationId);
    if (!owned.documents[entry.code]) {
      throw new NotFoundException('Documento no encontrado.');
    }
    const change = await this.vehicleRepository.removeDocument(
      vehicleId,
      entry.code,
    );
    if (!change) throw new NotFoundException(VEHICLE_NOT_FOUND_MESSAGE);
    if (change.previous) {
      await this.deleteStoredFile(change.previous.storagePath);
    }
    return change.vehicle;
  }

  async resolveFile(
    vehicleId: string,
    organizationId: string,
    rawType: string,
  ): Promise<VehicleDocumentFile> {
    const entry = await this.findCatalogEntry(organizationId, rawType, false);
    if (!entry) {
      throw new BadRequestException('Tipo de documento de vehículo no válido.');
    }
    const vehicle = await this.findOwned(vehicleId, organizationId);
    return this.fileOfEntry(vehicle, entry);
  }

  async fileOf(
    vehicle: Vehicle,
    rawType: string,
  ): Promise<VehicleDocumentFile> {
    const entry = await this.findCatalogEntry(
      vehicle.organizationId,
      rawType,
      false,
    );
    if (!entry) {
      throw new BadRequestException('Tipo de documento de vehículo no válido.');
    }
    return this.fileOfEntry(vehicle, entry);
  }

  private fileOfEntry(
    vehicle: Vehicle,
    entry: VehicleDocumentCatalogItem,
  ): VehicleDocumentFile {
    const stored = vehicle.documents[entry.code];
    if (!stored) throw new NotFoundException('Documento no encontrado.');
    return {
      absolutePath: this.fileStorage.resolvePath(stored.storagePath),
      mimeType: stored.mimeType,
      fileName: stored.fileName || entry.label,
    };
  }

  private parseExpiresAt(raw: unknown, requiresExpiry: boolean): string | null {
    const value = typeof raw === 'string' ? raw.trim() : raw;
    if (value === undefined || value === null || value === '') {
      if (requiresExpiry) {
        throw new BadRequestException(
          'La fecha de vencimiento es obligatoria.',
        );
      }
      return null;
    }
    const parsed = uploadVehicleDocumentSchema.safeParse({ expiresAt: value });
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0].message);
    }
    return parsed.data.expiresAt;
  }

  private async findCatalogEntry(
    organizationId: string,
    rawType: string,
    activeOnly: boolean,
  ): Promise<VehicleDocumentCatalogItem | null> {
    const code = rawType.trim();
    const entries = activeOnly
      ? await this.catalog.findActive(organizationId)
      : await this.catalog.findAll(organizationId);
    return entries.find((entry) => entry.code === code) ?? null;
  }

  private async deleteStoredFile(storagePath: string): Promise<void> {
    await unlink(this.fileStorage.resolvePath(storagePath)).catch(
      () => undefined,
    );
  }
}
