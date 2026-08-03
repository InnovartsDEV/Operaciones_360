import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateParameter, UpdateParameter } from '@repo/shared';
import {
  PARAMETER_REPOSITORY,
  type ParameterRepositoryPort,
} from '../domain/ports/parameter.repository.port';

@Injectable()
export class ParametersService {
  constructor(
    @Inject(PARAMETER_REPOSITORY)
    private readonly parameterRepository: ParameterRepositoryPort,
  ) {}

  create(organizationId: string, dto: CreateParameter) {
    return this.parameterRepository.create(organizationId, dto);
  }

  findAll(organizationId: string, parameterTypeId?: string) {
    return this.parameterRepository.findAll(organizationId, parameterTypeId);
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
    await this.findOwned(id, organizationId);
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
