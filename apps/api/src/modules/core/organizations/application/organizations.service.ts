import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  ORGANIZATION_REPOSITORY,
  type OrganizationRepositoryPort,
} from '../domain/ports/organization.repository.port';

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(ORGANIZATION_REPOSITORY)
    private readonly organizationRepository: OrganizationRepositoryPort,
  ) {}

  findAll() {
    return this.organizationRepository.findAll();
  }

  async grantSupportAccess(
    organizationId: string,
    userId: string,
  ): Promise<void> {
    const organization =
      await this.organizationRepository.findById(organizationId);
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }
    await this.organizationRepository.ensureAdminMember(organizationId, userId);
  }

  async findBySlug(slug: string) {
    const organization = await this.organizationRepository.findBySlug(slug);
    if (!organization) {
      throw new NotFoundException('Organization not found');
    }
    return organization;
  }
}
