import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  WASTE_REQUEST_CATALOG_CODES,
  type CreateParameter,
  type ParameterListQuery,
  type UpdateParameter,
} from '@repo/shared';
import {
  PARAMETER_REPOSITORY,
  type ParameterRepositoryPort,
} from '../domain/ports/parameter.repository.port';
import {
  PARAMETER_TYPE_REPOSITORY,
  type ParameterTypeRepositoryPort,
} from '../domain/ports/parameter-type.repository.port';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 500;

@Injectable()
export class ParametersService {
  constructor(
    @Inject(PARAMETER_REPOSITORY)
    private readonly parameterRepository: ParameterRepositoryPort,
    @Inject(PARAMETER_TYPE_REPOSITORY)
    private readonly parameterTypeRepository: ParameterTypeRepositoryPort,
  ) {}

  private async assertNotMeasurementUnit(parameterTypeId: string) {
    const type = await this.parameterTypeRepository.findById(parameterTypeId);
    if (type?.code === WASTE_REQUEST_CATALOG_CODES.measurementUnit) {
      throw new ForbiddenException(
        'Las unidades de medida son estándar del sistema y no se pueden modificar.',
      );
    }
  }

  async create(organizationId: string, dto: CreateParameter) {
    await this.assertNotMeasurementUnit(dto.parameterTypeId);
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

  async list(organizationId: string, query: ParameterListQuery) {
    const parameterTypeId = await this.resolveParameterTypeId(
      organizationId,
      query,
    );
    const filter = {
      parameterTypeId,
      active: query.active,
      search: query.search || undefined,
      ids: query.ids,
      sort: query.sort,
    };
    if (query.limit === undefined && query.offset === undefined) {
      return this.parameterRepository.findFiltered(organizationId, filter);
    }
    return this.parameterRepository.findAllPage(organizationId, {
      ...filter,
      limit: Math.min(query.limit ?? DEFAULT_LIMIT, MAX_LIMIT),
      offset: query.offset ?? 0,
    });
  }

  private async resolveParameterTypeId(
    organizationId: string,
    query: ParameterListQuery,
  ): Promise<string | undefined> {
    if (query.parameterTypeId) return query.parameterTypeId;
    if (!query.parameterTypeCode) return undefined;
    const type = await this.parameterTypeRepository.findByCode(
      organizationId,
      query.parameterTypeCode,
    );
    if (!type) {
      throw new NotFoundException(
        `El tipo de parámetro "${query.parameterTypeCode}" no existe.`,
      );
    }
    return type.id;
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
    await this.assertNotMeasurementUnit(existing.parameterTypeId);
    if (dto.parameterTypeId) {
      await this.assertNotMeasurementUnit(dto.parameterTypeId);
    }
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
    const existing = await this.findOwned(id, organizationId);
    await this.assertNotMeasurementUnit(existing.parameterTypeId);
    return this.parameterRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    const existing = await this.findOwned(id, organizationId);
    await this.assertNotMeasurementUnit(existing.parameterTypeId);
    return this.parameterRepository.update(id, { active });
  }
}
