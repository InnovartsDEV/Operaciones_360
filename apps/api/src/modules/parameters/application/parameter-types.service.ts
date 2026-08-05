import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateParameterType, UpdateParameterType } from '@repo/shared';
import {
  PARAMETER_TYPE_REPOSITORY,
  type ParameterTypeRepositoryPort,
} from '../domain/ports/parameter-type.repository.port';

@Injectable()
export class ParameterTypesService {
  constructor(
    @Inject(PARAMETER_TYPE_REPOSITORY)
    private readonly parameterTypeRepository: ParameterTypeRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateParameterType) {
    await this.assertUniqueCode(organizationId, dto.code);
    return this.parameterTypeRepository.create(organizationId, dto);
  }

  private async assertUniqueCode(
    organizationId: string,
    code: string,
    excludeId?: string,
  ) {
    const existing = await this.parameterTypeRepository.findByCode(
      organizationId,
      code,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe un tipo de parámetro con el código "${code}".`,
      );
    }
  }

  findAll(organizationId: string) {
    return this.parameterTypeRepository.findAll(organizationId);
  }

  private async findOwned(id: string, organizationId: string) {
    const parameterType = await this.parameterTypeRepository.findById(id);

    if (
      !parameterType ||
      (parameterType.organizationId !== null &&
        parameterType.organizationId !== organizationId)
    ) {
      throw new NotFoundException('Parameter type not found');
    }

    return parameterType;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateParameterType) {
    const existing = await this.findOwned(id, organizationId);

    if (existing.isSystem) {
      throw new ForbiddenException('System parameter types cannot be modified');
    }

    if (dto.code) {
      await this.assertUniqueCode(organizationId, dto.code, id);
    }

    return this.parameterTypeRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    const existing = await this.findOwned(id, organizationId);

    if (existing.isSystem) {
      throw new ForbiddenException('System parameter types cannot be deleted');
    }

    return this.parameterTypeRepository.remove(id);
  }
}
