import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateScale, UpdateScale } from '@repo/shared';
import {
  DISPOSAL_SITE_REPOSITORY,
  type DisposalSiteRepositoryPort,
} from '../../disposal-sites/domain/ports/disposal-site.repository.port';
import {
  SCALE_REPOSITORY,
  type ScaleRepositoryPort,
} from '../domain/ports/scale.repository.port';

@Injectable()
export class ScalesService {
  constructor(
    @Inject(SCALE_REPOSITORY)
    private readonly scaleRepository: ScaleRepositoryPort,
    @Inject(DISPOSAL_SITE_REPOSITORY)
    private readonly disposalSiteRepository: DisposalSiteRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateScale) {
    await this.assertUniqueCode(organizationId, dto.code);
    await this.assertValidDisposalSite(organizationId, dto.disposalSiteId);
    return this.scaleRepository.create(organizationId, dto);
  }

  private async assertUniqueCode(
    organizationId: string,
    code: string,
    excludeId?: string,
  ) {
    const existing = await this.scaleRepository.findByCode(
      organizationId,
      code,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe una báscula con el código "${code}".`,
      );
    }
  }

  findAll(organizationId: string) {
    return this.scaleRepository.findAll(organizationId);
  }

  private async findOwned(id: string, organizationId: string) {
    const scale = await this.scaleRepository.findById(id);

    if (!scale || scale.organizationId !== organizationId) {
      throw new NotFoundException('Scale not found');
    }

    return scale;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateScale) {
    await this.findOwned(id, organizationId);
    if (dto.code) {
      await this.assertUniqueCode(organizationId, dto.code, id);
    }
    if (dto.disposalSiteId) {
      await this.assertValidDisposalSite(organizationId, dto.disposalSiteId);
    }
    return this.scaleRepository.update(id, dto);
  }

  private async assertValidDisposalSite(
    organizationId: string,
    disposalSiteId: string,
  ) {
    const site = await this.disposalSiteRepository.findById(disposalSiteId);
    if (!site || site.organizationId !== organizationId) {
      throw new BadRequestException('Disposal site not found');
    }
    if (!site.active) {
      throw new BadRequestException(
        'El parque de disposición debe estar activo para asignarle básculas.',
      );
    }
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.scaleRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    await this.findOwned(id, organizationId);
    return this.scaleRepository.update(id, { active });
  }
}
