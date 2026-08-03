import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateDisposalSite, UpdateDisposalSite } from '@repo/shared';
import {
  DISPOSAL_SITE_REPOSITORY,
  type DisposalSiteRepositoryPort,
} from '../domain/ports/disposal-site.repository.port';

@Injectable()
export class DisposalSitesService {
  constructor(
    @Inject(DISPOSAL_SITE_REPOSITORY)
    private readonly disposalSiteRepository: DisposalSiteRepositoryPort,
  ) {}

  create(organizationId: string, dto: CreateDisposalSite) {
    return this.disposalSiteRepository.create(organizationId, dto);
  }

  findAll(organizationId: string) {
    return this.disposalSiteRepository.findAll(organizationId);
  }

  private async findOwned(id: string, organizationId: string) {
    const site = await this.disposalSiteRepository.findById(id);

    if (!site || site.organizationId !== organizationId) {
      throw new NotFoundException('Disposal site not found');
    }

    return site;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateDisposalSite) {
    await this.findOwned(id, organizationId);
    return this.disposalSiteRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.disposalSiteRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    await this.findOwned(id, organizationId);
    return this.disposalSiteRepository.update(id, { active });
  }
}
