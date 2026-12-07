import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AXLE_CONFIGURATION_DUPLICATE_MESSAGE,
  type CreateAxleConfiguration,
  type UpdateAxleConfiguration,
} from '@repo/shared';
import { isModuleEnabled } from '../../../../lib/organization-modules';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import {
  AXLE_CONFIGURATION_REPOSITORY,
  type AxleConfigurationListFilters,
  type AxleConfigurationRepositoryPort,
} from '../domain/ports/axle-configuration.repository.port';

const REFERENCES_CONFLICT_MESSAGE =
  'La configuración de ejes está en uso por vehículos o solicitudes y no puede eliminarse.';

const INVALID_VEHICLE_TYPE_MESSAGE =
  'El tipo de vehículo no es válido para la organización.';

@Injectable()
export class AxleConfigurationsService {
  constructor(
    @Inject(AXLE_CONFIGURATION_REPOSITORY)
    private readonly repository: AxleConfigurationRepositoryPort,
    private readonly prisma: PrismaService,
  ) {}

  async create(organizationId: string, dto: CreateAxleConfiguration) {
    await this.assertVehicleType(organizationId, dto.vehicleTypeId);
    await this.assertUniqueDesignacion(dto.vehicleTypeId, dto.designacion);
    return this.repository.create(organizationId, dto);
  }

  findAll(organizationId: string, query: AxleConfigurationListFilters) {
    return this.repository.findPage(organizationId, query);
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  findById(organizationId: string, id: string) {
    return this.repository.findById(organizationId, id);
  }

  findByIds(organizationId: string, ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.repository.findByIds(organizationId, ids);
  }

  async findActive(organizationId: string, vehicleTypeId?: string) {
    if (!(await isModuleEnabled(this.prisma, organizationId, 'WEIGHING'))) {
      return [];
    }
    return this.repository.findActive(organizationId, vehicleTypeId);
  }

  findActiveByVehicleType(organizationId: string, vehicleTypeId: string) {
    return this.findActive(organizationId, vehicleTypeId);
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateAxleConfiguration,
  ) {
    const existing = await this.findOwned(id, organizationId);
    if (dto.vehicleTypeId !== undefined) {
      await this.assertVehicleType(organizationId, dto.vehicleTypeId);
    }
    const vehicleTypeId = dto.vehicleTypeId ?? existing.vehicleTypeId;
    const designacion = dto.designacion ?? existing.designacion;
    if (
      vehicleTypeId !== existing.vehicleTypeId ||
      designacion !== existing.designacion
    ) {
      await this.assertUniqueDesignacion(vehicleTypeId, designacion, id);
    }
    return this.repository.update(id, dto);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    await this.findOwned(id, organizationId);
    return this.repository.setActive(id, active);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    const references = await this.repository.countReferences(id);
    if (references > 0) {
      throw new ConflictException(REFERENCES_CONFLICT_MESSAGE);
    }
    return this.repository.remove(id);
  }

  private async assertVehicleType(organizationId: string, id: string) {
    const valid = await this.repository.isVehicleType(organizationId, id);
    if (!valid) {
      throw new BadRequestException(INVALID_VEHICLE_TYPE_MESSAGE);
    }
  }

  private async assertUniqueDesignacion(
    vehicleTypeId: string,
    designacion: string,
    excludeId?: string,
  ) {
    const existing = await this.repository.findByDesignacion(
      vehicleTypeId,
      designacion,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(AXLE_CONFIGURATION_DUPLICATE_MESSAGE);
    }
  }

  private async findOwned(id: string, organizationId: string) {
    const axle = await this.repository.findById(organizationId, id);
    if (!axle) {
      throw new NotFoundException('Configuración de ejes no encontrada.');
    }
    return axle;
  }
}
