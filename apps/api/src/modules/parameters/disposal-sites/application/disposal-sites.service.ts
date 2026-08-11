import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateDisposalSite, UpdateDisposalSite } from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { ParametersService } from '../../application/parameters.service';
import { ParameterTypesService } from '../../application/parameter-types.service';
import {
  DISPOSAL_SITE_REPOSITORY,
  type DisposalSiteRepositoryPort,
} from '../domain/ports/disposal-site.repository.port';

@Injectable()
export class DisposalSitesService {
  constructor(
    @Inject(DISPOSAL_SITE_REPOSITORY)
    private readonly disposalSiteRepository: DisposalSiteRepositoryPort,
    private readonly prisma: PrismaService,
    private readonly parameterTypesService: ParameterTypesService,
    private readonly parametersService: ParametersService,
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
    if (dto.code) {
      await this.assertUniqueCode(organizationId, dto.code, id);
    }
    return this.disposalSiteRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.disposalSiteRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    const site = await this.findOwned(id, organizationId);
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

  async listWasteTypes(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.disposalSiteRepository.listWasteTypes(id);
  }

  async assignWasteType(
    id: string,
    organizationId: string,
    wasteTypeId: string,
  ) {
    await this.findOwned(id, organizationId);
    await this.assertValidWasteType(organizationId, wasteTypeId);
    await this.disposalSiteRepository.assignWasteType(id, wasteTypeId);
    return this.disposalSiteRepository.listWasteTypes(id);
  }

  async unassignWasteType(
    id: string,
    organizationId: string,
    wasteTypeId: string,
  ) {
    await this.findOwned(id, organizationId);
    await this.disposalSiteRepository.unassignWasteType(id, wasteTypeId);
    return this.disposalSiteRepository.listWasteTypes(id);
  }

  private async assertValidWasteType(
    organizationId: string,
    wasteTypeId: string,
  ) {
    const types = await this.parameterTypesService.findAll(organizationId);
    const wasteType = types.find(
      (t) => t.code === WASTE_REQUEST_CATALOG_CODES.wasteType,
    );
    const parameters = wasteType
      ? await this.parametersService.findAll(organizationId, wasteType.id)
      : [];
    if (!parameters.some((p) => p.id === wasteTypeId)) {
      throw new BadRequestException('Tipo de residuo no válido.');
    }
  }
}
