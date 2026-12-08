import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateDriverCrewMember,
  UpdateDriverCrewMember,
} from '@repo/shared';
import {
  DRIVER_CREW_MEMBER_REPOSITORY,
  type DriverCrewMemberRepositoryPort,
} from '../domain/ports/driver-crew-member.repository.port';
import {
  DRIVER_REPOSITORY,
  type DriverRepositoryPort,
} from '../../drivers/domain/ports/driver.repository.port';
import { isUniqueViolation } from '../../../domain/unique-violation';

@Injectable()
export class DriverCrewMembersService {
  constructor(
    @Inject(DRIVER_CREW_MEMBER_REPOSITORY)
    private readonly driverCrewMemberRepository: DriverCrewMemberRepositoryPort,
    @Inject(DRIVER_REPOSITORY)
    private readonly driverRepository: DriverRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateDriverCrewMember) {
    if (dto.driverId) {
      await this.assertDriverOwned(organizationId, dto.driverId);
    }
    const documentNumber = dto.documentNumber.trim();
    await this.assertUniqueDocument(organizationId, documentNumber);
    try {
      return await this.driverCrewMemberRepository.create(organizationId, {
        ...dto,
        documentNumber,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw this.duplicateDocumentError(documentNumber);
      }
      throw error;
    }
  }

  private duplicateDocumentError(documentNumber: string) {
    return new ConflictException(
      `Ya existe un auxiliar con el documento ${documentNumber}.`,
    );
  }

  private async assertUniqueDocument(
    organizationId: string,
    documentNumber: string,
    excludeId?: string,
  ) {
    const existing = await this.driverCrewMemberRepository.findByDocument(
      organizationId,
      documentNumber,
    );
    if (existing && existing.id !== excludeId) {
      throw this.duplicateDocumentError(documentNumber);
    }
  }

  findAll(organizationId: string) {
    return this.driverCrewMemberRepository.findAll(organizationId);
  }

  private async findOwned(id: string, organizationId: string) {
    const member = await this.driverCrewMemberRepository.findById(id);

    if (!member || member.organizationId !== organizationId) {
      throw new NotFoundException('Driver crew member not found');
    }

    return member;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateDriverCrewMember,
  ) {
    const current = await this.findOwned(id, organizationId);
    if (dto.driverId) {
      await this.assertDriverOwned(organizationId, dto.driverId);
    }
    const documentNumber = dto.documentNumber?.trim();
    if (
      documentNumber !== undefined &&
      documentNumber !== current.documentNumber
    ) {
      await this.assertUniqueDocument(organizationId, documentNumber, id);
    }
    try {
      return await this.driverCrewMemberRepository.update(id, {
        ...dto,
        ...(documentNumber !== undefined ? { documentNumber } : {}),
      });
    } catch (error) {
      if (isUniqueViolation(error) && documentNumber !== undefined) {
        throw this.duplicateDocumentError(documentNumber);
      }
      throw error;
    }
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    await this.driverCrewMemberRepository.remove(id);
  }

  private async assertDriverOwned(organizationId: string, driverId: string) {
    const driver = await this.driverRepository.findById(driverId);

    if (!driver || driver.organizationId !== organizationId) {
      throw new BadRequestException('Driver not found');
    }
  }
}
