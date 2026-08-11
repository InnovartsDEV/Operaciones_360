import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateTreatment,
  Treatment,
  TreatmentWithWasteTypeIds,
  UpdateTreatment,
} from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { ParametersService } from '../../../parameters/application/parameters.service';
import { ParameterTypesService } from '../../../parameters/application/parameter-types.service';
import {
  TREATMENT_REPOSITORY,
  type TreatmentRepositoryPort,
} from '../domain/ports/treatment.repository.port';

@Injectable()
export class TreatmentsService {
  constructor(
    @Inject(TREATMENT_REPOSITORY)
    private readonly treatmentRepository: TreatmentRepositoryPort,
    private readonly parameterTypesService: ParameterTypesService,
    private readonly parametersService: ParametersService,
  ) {}

  async create(
    organizationId: string,
    dto: CreateTreatment,
  ): Promise<Treatment> {
    await this.assertUniqueCode(organizationId, dto.code);
    return this.treatmentRepository.create(organizationId, dto);
  }

  findAll(
    organizationId: string,
    includeInactive: boolean,
    search?: string,
  ): Promise<TreatmentWithWasteTypeIds[]> {
    return this.treatmentRepository.findAll(organizationId, {
      search,
      includeInactive,
    });
  }

  private async findOwned(id: string, organizationId: string) {
    const treatment = await this.treatmentRepository.findById(id);
    if (!treatment || treatment.organizationId !== organizationId) {
      throw new NotFoundException('Tratamiento no encontrado');
    }
    return treatment;
  }

  findById(id: string, organizationId: string): Promise<Treatment> {
    return this.findOwned(id, organizationId);
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateTreatment,
  ): Promise<Treatment> {
    const current = await this.findOwned(id, organizationId);
    if (dto.code && dto.code !== current.code) {
      await this.assertUniqueCode(organizationId, dto.code, id);
    }
    return this.treatmentRepository.update(id, dto);
  }

  async setActive(
    id: string,
    organizationId: string,
    active: boolean,
  ): Promise<Treatment> {
    await this.findOwned(id, organizationId);
    return this.treatmentRepository.setActive(id, active);
  }

  async remove(id: string, organizationId: string): Promise<Treatment> {
    await this.findOwned(id, organizationId);
    return this.treatmentRepository.remove(id);
  }

  async assignWasteType(
    id: string,
    organizationId: string,
    wasteTypeId: string,
  ): Promise<void> {
    await this.findOwned(id, organizationId);
    await this.assertValidWasteType(organizationId, wasteTypeId);
    await this.treatmentRepository.assignWasteType(id, wasteTypeId);
  }

  async unassignWasteType(
    id: string,
    organizationId: string,
    wasteTypeId: string,
  ): Promise<void> {
    await this.findOwned(id, organizationId);
    await this.treatmentRepository.unassignWasteType(id, wasteTypeId);
  }

  findByWasteType(
    organizationId: string,
    wasteTypeId: string,
  ): Promise<Treatment[]> {
    return this.treatmentRepository.findByWasteType(
      organizationId,
      wasteTypeId,
    );
  }

  private async assertUniqueCode(
    organizationId: string,
    code: string,
    excludeId?: string,
  ) {
    const existing = await this.treatmentRepository.findByCode(
      organizationId,
      code,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe un tratamiento con el código "${code}".`,
      );
    }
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
