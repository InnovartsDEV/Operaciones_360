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
  VehicleDocumentType,
  VehicleDocumentUploader,
  VehicleDocumentView,
} from '@repo/shared';
import {
  VEHICLE_DOCUMENT_LABELS,
  isVehicleDocumentType,
  uploadVehicleDocumentSchema,
} from '@repo/shared';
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
  ) {}

  toViews(vehicle: Vehicle, now: Date = new Date()): VehicleDocumentView[] {
    return toVehicleDocumentViews(vehicle.documents, bogotaCalendarDate(now));
  }

  toResponse(vehicle: Vehicle, now: Date = new Date()): VehicleResponse {
    return { ...vehicle, documents: this.toViews(vehicle, now) };
  }

  toDriverVehicle(vehicle: Vehicle, now: Date = new Date()): DriverVehicle {
    return {
      id: vehicle.id,
      plate: vehicleLabel(vehicle),
      name: vehicle.name,
      documents: this.toViews(vehicle, now),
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
      const type = this.parseType(input.type);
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
      const parsed = uploadVehicleDocumentSchema.safeParse({
        expiresAt: input.expiresAt,
      });
      if (!parsed.success) {
        throw new BadRequestException(parsed.error.issues[0].message);
      }
      await this.findOwned(input.vehicleId, input.organizationId);
      const change = await this.vehicleRepository.setDocument(
        input.vehicleId,
        type,
        {
          storagePath: file.filename,
          fileName: safeFileName(file.originalname),
          mimeType: file.mimetype,
          expiresAt: parsed.data.expiresAt,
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
    const type = this.parseType(rawType);
    const owned = await this.findOwned(vehicleId, organizationId);
    if (!owned.documents[type]) {
      throw new NotFoundException('Documento no encontrado.');
    }
    const change = await this.vehicleRepository.removeDocument(vehicleId, type);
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
    const type = this.parseType(rawType);
    const vehicle = await this.findOwned(vehicleId, organizationId);
    return this.fileOf(vehicle, type);
  }

  fileOf(vehicle: Vehicle, rawType: string): VehicleDocumentFile {
    const type = this.parseType(rawType);
    const stored = vehicle.documents[type];
    if (!stored) throw new NotFoundException('Documento no encontrado.');
    return {
      absolutePath: this.fileStorage.resolvePath(stored.storagePath),
      mimeType: stored.mimeType,
      fileName: stored.fileName || VEHICLE_DOCUMENT_LABELS[type],
    };
  }

  private parseType(raw: string): VehicleDocumentType {
    if (!isVehicleDocumentType(raw)) {
      throw new BadRequestException('Tipo de documento de vehículo no válido.');
    }
    return raw;
  }

  private async deleteStoredFile(storagePath: string): Promise<void> {
    await unlink(this.fileStorage.resolvePath(storagePath)).catch(
      () => undefined,
    );
  }
}
