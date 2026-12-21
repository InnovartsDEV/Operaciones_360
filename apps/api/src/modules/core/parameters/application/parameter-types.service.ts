import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateParameterType,
  OrganizationModuleCode,
  UpdateParameterType,
} from '@repo/shared';
import { DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE } from '@repo/shared';
import { getEnabledModules } from '../../../../lib/organization-modules';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import {
  PARAMETER_TYPE_REPOSITORY,
  type ParameterTypeRepositoryPort,
} from '../domain/ports/parameter-type.repository.port';

const REQUIRED_MODULES_BY_TYPE_CODE: Readonly<
  Record<string, readonly OrganizationModuleCode[]>
> = {
  [DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE]: ['WEIGHING'],
};

@Injectable()
export class ParameterTypesService {
  constructor(
    @Inject(PARAMETER_TYPE_REPOSITORY)
    private readonly parameterTypeRepository: ParameterTypeRepositoryPort,
    private readonly prisma: PrismaService,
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

  async findAll(organizationId: string) {
    const [types, modules] = await Promise.all([
      this.parameterTypeRepository.findAll(organizationId),
      getEnabledModules(this.prisma, organizationId),
    ]);
    return types.filter((type) => {
      const required = REQUIRED_MODULES_BY_TYPE_CODE[type.code];
      return !required || required.every((module) => modules.has(module));
    });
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
