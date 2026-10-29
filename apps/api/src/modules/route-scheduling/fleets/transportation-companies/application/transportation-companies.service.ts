import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateTransportationCompany,
  UpdateTransportationCompany,
} from '@repo/shared';
import { isUniqueViolation } from '../../../domain/unique-violation';
import {
  TRANSPORTATION_COMPANY_REPOSITORY,
  type TransportationCompanyRepositoryPort,
} from '../domain/ports/transportation-company.repository.port';

@Injectable()
export class TransportationCompaniesService {
  constructor(
    @Inject(TRANSPORTATION_COMPANY_REPOSITORY)
    private readonly companyRepository: TransportationCompanyRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateTransportationCompany) {
    const numberDocument = dto.numberDocument.trim();
    await this.assertUniqueDocument(
      organizationId,
      dto.typeDocument,
      numberDocument,
    );

    try {
      return await this.companyRepository.create(organizationId, {
        ...dto,
        numberDocument,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw this.duplicateDocumentError(dto.typeDocument, numberDocument);
      }
      throw error;
    }
  }

  private duplicateDocumentError(
    typeDocument: string,
    numberDocument: string,
    inactive = false,
  ) {
    const suffix = inactive
      ? ' Está inactiva; reactívala en lugar de crear una nueva.'
      : '';
    return new ConflictException(
      `Ya existe una empresa transportadora con el documento ${typeDocument} ${numberDocument}.${suffix}`,
    );
  }

  private async assertUniqueDocument(
    organizationId: string,
    typeDocument: string,
    numberDocument: string,
    excludeId?: string,
  ) {
    const existing = await this.companyRepository.findByDocument(
      organizationId,
      typeDocument,
      numberDocument,
    );
    if (existing && existing.id !== excludeId) {
      throw this.duplicateDocumentError(
        typeDocument,
        numberDocument,
        !existing.isActive,
      );
    }
  }

  findAll(organizationId: string) {
    return this.companyRepository.findAll(organizationId);
  }

  private async findOwned(id: string, organizationId: string) {
    const company = await this.companyRepository.findById(id);

    if (!company || company.organizationId !== organizationId) {
      throw new NotFoundException('Transportation company not found');
    }

    return company;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateTransportationCompany,
  ) {
    const current = await this.findOwned(id, organizationId);
    const numberDocument = dto.numberDocument?.trim();
    const typeDocument = dto.typeDocument ?? current.typeDocument;
    const effectiveNumber = numberDocument ?? current.numberDocument;

    if (
      typeDocument !== current.typeDocument ||
      effectiveNumber !== current.numberDocument
    ) {
      await this.assertUniqueDocument(
        organizationId,
        typeDocument,
        effectiveNumber,
        id,
      );
    }

    const data =
      numberDocument === undefined ? dto : { ...dto, numberDocument };

    try {
      return await this.companyRepository.update(id, data);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw this.duplicateDocumentError(typeDocument, effectiveNumber);
      }
      throw error;
    }
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.companyRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, isActive: boolean) {
    await this.findOwned(id, organizationId);
    return this.companyRepository.setActive(id, isActive);
  }
}
