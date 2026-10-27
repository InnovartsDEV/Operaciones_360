import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateWasteType,
  UpdateWasteType,
  WasteTypeListQuery,
} from '@repo/shared';
import {
  WASTE_TYPE_REPOSITORY,
  type WasteTypeRepositoryPort,
} from '../domain/ports/waste-type.repository.port';

const REFERENCES_CONFLICT_MESSAGE =
  'El tipo de residuo está en uso por solicitudes, tratamientos, tarifas, rutas, servicios o pesajes y no puede eliminarse.';

const INVALID_UNIT_MESSAGE =
  'La unidad de medida por defecto no es válida para la organización.';

@Injectable()
export class WasteTypesService {
  constructor(
    @Inject(WASTE_TYPE_REPOSITORY)
    private readonly wasteTypeRepository: WasteTypeRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateWasteType) {
    await this.assertUniqueCode(organizationId, dto.code);
    await this.assertValidUnit(organizationId, dto.defaultMeasurementUnitId);
    const data = this.normalize(dto);
    if (!data.defaultMeasurementUnitId) {
      data.defaultMeasurementUnitId =
        await this.wasteTypeRepository.findKgUnitId(organizationId);
    }
    return this.wasteTypeRepository.create(organizationId, data);
  }

  findAll(organizationId: string, query: WasteTypeListQuery) {
    if (query.ids) {
      return this.findManyByIds(organizationId, query.ids);
    }
    return this.wasteTypeRepository.findPage(organizationId, query);
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async findActiveInOrganization(organizationId: string, id: string) {
    const wasteType = await this.wasteTypeRepository.findById(id);
    if (
      !wasteType ||
      wasteType.organizationId !== organizationId ||
      !wasteType.active
    ) {
      return null;
    }
    return wasteType;
  }

  findManyByIds(organizationId: string, ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.wasteTypeRepository.findManyByIds(organizationId, ids);
  }

  async update(id: string, organizationId: string, dto: UpdateWasteType) {
    const current = await this.findOwned(id, organizationId);
    if (dto.code !== undefined) {
      await this.assertUniqueCode(organizationId, dto.code, id);
    }
    await this.assertValidUnit(organizationId, dto.defaultMeasurementUnitId);
    const data = this.normalize(dto);
    if ('defaultMeasurementUnitId' in data && !data.defaultMeasurementUnitId) {
      data.defaultMeasurementUnitId =
        await this.wasteTypeRepository.findKgUnitId(organizationId);
    }
    const effectiveUnit =
      dto.defaultMeasurementUnitId !== undefined
        ? dto.defaultMeasurementUnitId
        : current.defaultMeasurementUnitId;
    if (!effectiveUnit) {
      data.lockMeasurementUnit = false;
    }
    return this.wasteTypeRepository.update(id, data);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    await this.findOwned(id, organizationId);
    return this.wasteTypeRepository.update(id, { active });
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    const references = await this.wasteTypeRepository.countReferences(id);
    if (references > 0) {
      throw new ConflictException(REFERENCES_CONFLICT_MESSAGE);
    }
    return this.wasteTypeRepository.remove(id);
  }

  private normalize<T extends UpdateWasteType>(dto: T): T {
    const data = { ...dto };
    if (data.codigoRespel !== undefined) {
      const trimmed = data.codigoRespel?.trim();
      data.codigoRespel = trimmed ? trimmed : null;
    }
    if ('defaultMeasurementUnitId' in data && !data.defaultMeasurementUnitId) {
      data.defaultMeasurementUnitId = null;
      data.lockMeasurementUnit = false;
    }
    return data;
  }

  private async assertUniqueCode(
    organizationId: string,
    code: string,
    excludeId?: string,
  ) {
    const existing = await this.wasteTypeRepository.findByCode(
      organizationId,
      code,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe un tipo de residuo con el código "${code}".`,
      );
    }
  }

  private async assertValidUnit(
    organizationId: string,
    unitId: string | null | undefined,
  ) {
    if (!unitId) return;
    const valid = await this.wasteTypeRepository.isMeasurementUnit(
      organizationId,
      unitId,
    );
    if (!valid) {
      throw new BadRequestException(INVALID_UNIT_MESSAGE);
    }
  }

  private async findOwned(id: string, organizationId: string) {
    const wasteType = await this.wasteTypeRepository.findById(id);
    if (!wasteType || wasteType.organizationId !== organizationId) {
      throw new NotFoundException('Waste type not found');
    }
    return wasteType;
  }
}
