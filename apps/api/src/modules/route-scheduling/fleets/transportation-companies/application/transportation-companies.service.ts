import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateTransportationCompany,
  UpdateTransportationCompany,
} from '@repo/shared';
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

  create(organizationId: string, dto: CreateTransportationCompany) {
    return this.companyRepository.create(organizationId, dto);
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
    await this.findOwned(id, organizationId);
    return this.companyRepository.update(id, dto);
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
