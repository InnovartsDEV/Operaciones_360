import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { CreateDisposalSite, UpdateDisposalSite } from '@repo/shared';
import {
  DISPOSAL_SITE_REPOSITORY,
  type DisposalSiteRepositoryPort,
} from '../domain/ports/disposal-site.repository.port';
import {
  DISPOSAL_SITE_TREATMENT_LINKS,
  type DisposalSiteTreatmentLinksPort,
} from '../domain/ports/disposal-site-treatment-links.port';
import { NEUTRAL_DISPOSAL_SITE_TREATMENT_LINKS } from '../domain/neutral-disposal-site-treatment-links';

const TREATMENT_LINKS_CONFLICT_MESSAGE =
  'La celda está asignada a tratamientos activos. Reasígnalos antes de eliminarla o inactivarla.';

@Injectable()
export class DisposalSitesService {
  private readonly treatmentLinks: DisposalSiteTreatmentLinksPort;

  constructor(
    @Inject(DISPOSAL_SITE_REPOSITORY)
    private readonly disposalSiteRepository: DisposalSiteRepositoryPort,
    @Optional()
    @Inject(DISPOSAL_SITE_TREATMENT_LINKS)
    treatmentLinks?: DisposalSiteTreatmentLinksPort,
  ) {
    this.treatmentLinks =
      treatmentLinks ?? NEUTRAL_DISPOSAL_SITE_TREATMENT_LINKS;
  }

  async create(organizationId: string, dto: CreateDisposalSite) {
    await this.assertUniqueCode(organizationId, dto.code);
    return this.disposalSiteRepository.create(organizationId, dto);
  }

  private async assertUniqueCode(
    organizationId: string,
    code: string,
    excludeId?: string,
  ) {
    const existing = await this.disposalSiteRepository.findByCode(
      organizationId,
      code,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe un parque con el código "${code}".`,
      );
    }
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
    if (dto.active === false) {
      await this.assertNoActiveTreatmentLinks(id);
    }
    if (dto.code) {
      await this.assertUniqueCode(organizationId, dto.code, id);
    }
    return this.disposalSiteRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    await this.assertNoActiveTreatmentLinks(id);
    return this.disposalSiteRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    await this.findOwned(id, organizationId);
    if (!active) {
      await this.assertNoActiveTreatmentLinks(id);
    }
    return this.disposalSiteRepository.update(id, { active });
  }

  async findTreatmentLinks(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.treatmentLinks.findTreatmentLinks(id);
  }

  private async assertNoActiveTreatmentLinks(id: string) {
    const count = await this.treatmentLinks.countActiveTreatmentLinks(id);
    if (count > 0) {
      throw new ConflictException(TREATMENT_LINKS_CONFLICT_MESSAGE);
    }
  }
}
