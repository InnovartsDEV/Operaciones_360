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
  TreatmentWasteTypeItem,
  TreatmentWithDisposalSite,
  TreatmentWithWasteTypes,
  UpdateTreatment,
} from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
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
    private readonly prisma: PrismaService,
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
    wasteTypeId?: string,
  ): Promise<TreatmentWithWasteTypes[]> {
    return this.treatmentRepository.findAll(organizationId, {
      search,
      includeInactive,
      wasteTypeId,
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

  async setWasteTypes(
    id: string,
    organizationId: string,
    items: TreatmentWasteTypeItem[],
  ): Promise<TreatmentWithWasteTypes> {
    await this.findOwned(id, organizationId);
    await this.assertValidWasteTypes(
      organizationId,
      items.map((item) => item.wasteTypeId),
    );
    await this.assertValidDisposalSites(
      organizationId,
      items.map((item) => item.disposalSiteId),
    );
    await this.treatmentRepository.replaceWasteTypes(id, items);
    const updated = await this.treatmentRepository.findByIdWithWasteTypes(id);
    if (!updated) {
      throw new NotFoundException('Tratamiento no encontrado');
    }
    return updated;
  }

  findByWasteType(
    organizationId: string,
    wasteTypeId: string,
  ): Promise<TreatmentWithDisposalSite[]> {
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

  private async assertValidWasteTypes(
    organizationId: string,
    wasteTypeIds: string[],
  ) {
    if (wasteTypeIds.length === 0) return;
    const types = await this.parameterTypesService.findAll(organizationId);
    const wasteType = types.find(
      (t) => t.code === WASTE_REQUEST_CATALOG_CODES.wasteType,
    );
    const parameters = wasteType
      ? await this.parametersService.findAll(organizationId, wasteType.id)
      : [];
    const valid = new Set(parameters.map((p) => p.id));
    if (wasteTypeIds.some((wasteTypeId) => !valid.has(wasteTypeId))) {
      throw new BadRequestException(
        'Uno o más tipos de residuo no son válidos.',
      );
    }
  }

  private async assertValidDisposalSites(
    organizationId: string,
    disposalSiteIds: string[],
  ) {
    const unique = [...new Set(disposalSiteIds)];
    if (unique.length === 0) return;
    const count = await this.prisma.disposalSite.count({
      where: {
        id: { in: unique },
        organizationId,
        deletedAt: null,
        active: true,
      },
    });
    if (count !== unique.length) {
      throw new BadRequestException(
        'Una o más celdas de disposición no son válidas o están inactivas.',
      );
    }
  }
}
