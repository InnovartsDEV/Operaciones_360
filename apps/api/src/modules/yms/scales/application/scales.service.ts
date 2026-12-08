import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateScale, UpdateScale } from '@repo/shared';
import {
  SCALE_REPOSITORY,
  type ScaleRepositoryPort,
} from '../domain/ports/scale.repository.port';

@Injectable()
export class ScalesService {
  constructor(
    @Inject(SCALE_REPOSITORY)
    private readonly scaleRepository: ScaleRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateScale) {
    await this.assertUniqueCode(organizationId, dto.code);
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
    return this.scaleRepository.update(id, dto);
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
