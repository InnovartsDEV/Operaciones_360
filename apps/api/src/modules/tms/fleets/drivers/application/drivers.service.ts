import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  normalizeTypedDocumentNumber,
  type CreateDriver,
  type FleetOwnerFilter,
  type UpdateDriver,
} from '@repo/shared';
import { isUniqueViolation } from '../../../domain/unique-violation';
import {
  DRIVER_REPOSITORY,
  type DriverRepositoryPort,
} from '../domain/ports/driver.repository.port';

@Injectable()
export class DriversService {
  constructor(
    @Inject(DRIVER_REPOSITORY)
    private readonly driverRepository: DriverRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateDriver) {
    const numberDocument = normalizeTypedDocumentNumber(
      dto.typeDocument,
      dto.numberDocument,
    );
    await this.assertUniqueDocument(
      organizationId,
      dto.typeDocument,
      numberDocument,
    );
    try {
      return await this.driverRepository.create(organizationId, {
        ...dto,
        numberDocument,
      });
    } catch (error) {
      throw this.mapUniqueViolation(error, dto.typeDocument, numberDocument);
    }
  }

  private duplicateMessage(typeDocument: string, numberDocument: string) {
    return `Ya existe un conductor con el documento ${typeDocument} ${numberDocument}.`;
  }

  private mapUniqueViolation(
    error: unknown,
    typeDocument: string,
    numberDocument: string,
  ) {
    if (isUniqueViolation(error)) {
      return new ConflictException(
        this.duplicateMessage(typeDocument, numberDocument),
      );
    }
    return error;
  }

  private async assertUniqueDocument(
    organizationId: string,
    typeDocument: string,
    numberDocument: string,
    excludeId?: string,
  ) {
    const existing = await this.driverRepository.findByDocument(
      organizationId,
      typeDocument,
      numberDocument,
    );
    if (existing && existing.id !== excludeId) {
      const base = this.duplicateMessage(typeDocument, numberDocument);
      throw new ConflictException(
        existing.isActive
          ? base
          : `${base} Está inactivo; reactívalo en lugar de crear uno nuevo.`,
      );
    }
  }

  findAll(organizationId: string, owner: FleetOwnerFilter = 'all') {
    return this.driverRepository.findAll(organizationId, owner);
  }

  private async findOwned(id: string, organizationId: string) {
    const driver = await this.driverRepository.findById(id);

    if (!driver || driver.organizationId !== organizationId) {
      throw new NotFoundException('Driver not found');
    }

    return driver;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateDriver) {
    const current = await this.findOwned(id, organizationId);

    const typeDocument = dto.typeDocument ?? current.typeDocument;
    const numberDocument = normalizeTypedDocumentNumber(
      typeDocument,
      dto.numberDocument ?? current.numberDocument,
    );
    const keyChanged =
      typeDocument !== current.typeDocument ||
      numberDocument !== current.numberDocument;

    if (keyChanged) {
      await this.assertUniqueDocument(
        organizationId,
        typeDocument,
        numberDocument,
        id,
      );
    }

    const data: UpdateDriver =
      dto.numberDocument !== undefined ||
      numberDocument !== current.numberDocument
        ? { ...dto, numberDocument }
        : dto;

    try {
      return await this.driverRepository.update(id, data);
    } catch (error) {
      throw this.mapUniqueViolation(error, typeDocument, numberDocument);
    }
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.driverRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, isActive: boolean) {
    await this.findOwned(id, organizationId);
    return this.driverRepository.setActive(id, isActive);
  }
}
