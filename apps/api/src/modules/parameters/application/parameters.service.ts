import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateParameter, UpdateParameter } from '@repo/shared';
import {
  PARAMETER_REPOSITORY,
  type ParameterRepositoryPort,
} from '../domain/ports/parameter.repository.port';

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 20;

@Injectable()
export class ParametersService {
  constructor(
    @Inject(PARAMETER_REPOSITORY)
    private readonly parameterRepository: ParameterRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateParameter) {
    await this.assertUniqueCode(organizationId, dto.parameterTypeId, dto.code);
    return this.parameterRepository.create(organizationId, dto);
  }

  private async assertUniqueCode(
    organizationId: string,
    parameterTypeId: string,
    code: string,
    excludeId?: string,
  ) {
    const existing = await this.parameterRepository.findByCode(
      organizationId,
      parameterTypeId,
      code,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe un parámetro con el código "${code}" en este tipo.`,
      );
    }
  }

  findAll(organizationId: string, parameterTypeId?: string) {
    return this.parameterRepository.findAll(organizationId, parameterTypeId);
  }

  findAllPaginated(
    organizationId: string,
    parameterTypeId: string,
    limit?: number,
    offset?: number,
  ) {
    return this.parameterRepository.findAllPage(organizationId, {
      parameterTypeId,
      limit: Math.min(limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: offset ?? 0,
    });
  }

  findAllByTypeIds(organizationId: string, parameterTypeIds: string[]) {
    return this.parameterRepository.findAllByTypeIds(
      organizationId,
      parameterTypeIds,
    );
  }

  private async findOwned(id: string, organizationId: string) {
    const parameter = await this.parameterRepository.findById(id);

    if (!parameter || parameter.organizationId !== organizationId) {
      throw new NotFoundException('Parameter not found');
    }

    return parameter;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateParameter) {
    const existing = await this.findOwned(id, organizationId);
    if (dto.code) {
      const parameterTypeId = dto.parameterTypeId ?? existing.parameterTypeId;
      await this.assertUniqueCode(
        organizationId,
        parameterTypeId,
        dto.code,
        id,
      );
    }
    return this.parameterRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.parameterRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    await this.findOwned(id, organizationId);
    return this.parameterRepository.update(id, { active });
  }
}
