import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateDisposalSite, UpdateDisposalSite } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  DISPOSAL_SITE_REPOSITORY,
  type DisposalSiteRepositoryPort,
} from '../domain/ports/disposal-site.repository.port';

const TREATMENT_LINKS_CONFLICT_MESSAGE =
  'La celda está asignada a tratamientos activos. Reasígnalos antes de eliminarla o inactivarla.';

@Injectable()
export class DisposalSitesService {
  constructor(
    @Inject(DISPOSAL_SITE_REPOSITORY)
    private readonly disposalSiteRepository: DisposalSiteRepositoryPort,
    private readonly prisma: PrismaService,
  ) {}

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
    const site = await this.findOwned(id, organizationId);
    if (!active) {
      await this.assertNoActiveTreatmentLinks(id);
    }
    const updated = await this.disposalSiteRepository.update(id, { active });

    if (!active && site.active) {
      const dependentScales = await this.prisma.scale.count({
        where: { disposalSiteId: id, active: true, deletedAt: null },
      });
      if (dependentScales > 0) {
        return {
          site: updated,
          warning: `Este sitio tiene ${dependentScales} báscula(s) activa(s) asociada(s); quedarán apuntando a un sitio inactivo.`,
        };
      }
    }

    return { site: updated, warning: undefined };
  }

  async findTreatmentLinks(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.disposalSiteRepository.findTreatmentLinks(id);
  }

  private async assertNoActiveTreatmentLinks(id: string) {
    const count =
      await this.disposalSiteRepository.countActiveTreatmentLinks(id);
    if (count > 0) {
      throw new ConflictException(TREATMENT_LINKS_CONFLICT_MESSAGE);
    }
  }
}
