import {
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

  create(organizationId: string, dto: CreateParameterType) {
    return this.parameterTypeRepository.create(organizationId, dto);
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
