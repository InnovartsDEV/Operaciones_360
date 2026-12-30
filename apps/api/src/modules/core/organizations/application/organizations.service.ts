import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { OrganizationListQuery } from '@repo/shared';
import {
  ORGANIZATION_REPOSITORY,
  type OrganizationRepositoryPort,
} from '../domain/ports/organization.repository.port';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 500;

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(ORGANIZATION_REPOSITORY)
    private readonly organizationRepository: OrganizationRepositoryPort,
  ) {}

  findAll(query: OrganizationListQuery = {}) {
    const search = query.search || undefined;
    if (query.limit === undefined && query.offset === undefined) {
      return this.organizationRepository.findAll(search);
    }
    return this.organizationRepository.findPage({
      search,
      limit: Math.min(query.limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: query.offset ?? 0,
    });
  }

  findForUser(userId: string, query: OrganizationListQuery) {
    return this.organizationRepository.findPage({
      userId,
      search: query.search || undefined,
      limit: Math.min(query.limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: query.offset ?? 0,
    });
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
