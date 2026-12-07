import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { TariffStatus } from '@prisma/client';
import type {
  AssignClienteTarifaVehiculo,
  CreateTarifaVehiculo,
  UpdateTarifaVehiculo,
} from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { ClientsService } from '../../clients/application/clients.service';
import {
  TARIFA_VEHICULO_REPOSITORY,
  type TarifaVehiculoRepositoryPort,
  type TarifaVehiculoSelectableFilter,
} from '../domain/ports/tarifa-vehiculo.repository.port';

const MAX_LIMIT = 500;

@Injectable()
export class TarifasVehiculoService {
  constructor(
    @Inject(TARIFA_VEHICULO_REPOSITORY)
    private readonly repository: TarifaVehiculoRepositoryPort,
    private readonly clientsService: ClientsService,
    private readonly prisma: PrismaService,
  ) {}

  async create(organizationId: string, dto: CreateTarifaVehiculo) {
    await this.assertUniqueName(organizationId, dto.name);
    await this.assertValidVehicleType(organizationId, dto.vehicleTypeId);
    await this.assertUniqueVehicleType(organizationId, dto.vehicleTypeId);
    return this.repository.create(organizationId, dto);
  }

  findAll(
    organizationId: string,
    search?: string,
    limit?: number,
    offset?: number,
  ) {
    return this.repository.findAll(organizationId, {
      search,
      limit: limit === undefined ? undefined : Math.min(limit, MAX_LIMIT),
      offset: offset ?? 0,
    });
  }

  private async findOwned(id: string, organizationId: string) {
    const tarifa = await this.repository.findById(id);
    if (!tarifa || tarifa.organizationId !== organizationId) {
      throw new NotFoundException('Tarifa de vehículo no encontrada.');
    }
    return tarifa;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateTarifaVehiculo) {
    const existing = await this.findOwned(id, organizationId);
    if (dto.name) {
      await this.assertUniqueName(organizationId, dto.name, id);
    }
    if (dto.vehicleTypeId && dto.vehicleTypeId !== existing.vehicleTypeId) {
      await this.assertValidVehicleType(organizationId, dto.vehicleTypeId);
      await this.assertUniqueVehicleType(organizationId, dto.vehicleTypeId, id);
    }
    return this.repository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.repository.remove(id);
  }

  async setStatus(id: string, organizationId: string, status: TariffStatus) {
    await this.findOwned(id, organizationId);
    return this.repository.setStatus(id, status);
  }

  findSelectable(
    organizationId: string,
    clientId: string | null,
    filter: TarifaVehiculoSelectableFilter = {},
  ) {
    return this.repository.findSelectable(organizationId, clientId, filter);
  }

  async listByClient(clientId: string, organizationId: string) {
    await this.clientsService.findOne(clientId, organizationId);
    return this.repository.listByClient(clientId);
  }

  async assignToClient(
    clientId: string,
    organizationId: string,
    dto: AssignClienteTarifaVehiculo,
  ) {
    await this.clientsService.findOne(clientId, organizationId);
    await this.findOwned(dto.tarifaVehiculoId, organizationId);
    return this.repository.assignToClient(clientId, dto);
  }

  async unassignFromClient(
    clientId: string,
    tarifaVehiculoId: string,
    organizationId: string,
  ) {
    await this.clientsService.findOne(clientId, organizationId);
    await this.findOwned(tarifaVehiculoId, organizationId);
    const assignment = await this.repository.findAssignment(
      clientId,
      tarifaVehiculoId,
    );
    if (!assignment) {
      throw new NotFoundException(
        'La tarifa de vehículo no está asignada al cliente.',
      );
    }
    return this.repository.unassignFromClient(clientId, tarifaVehiculoId);
  }

  private async assertUniqueName(
    organizationId: string,
    name: string,
    excludeId?: string,
  ) {
    const existing = await this.repository.findByName(organizationId, name);
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe una tarifa con el nombre "${name}".`,
      );
    }
  }

  private async assertUniqueVehicleType(
    organizationId: string,
    vehicleTypeId: string,
    excludeId?: string,
  ) {
    const existing = await this.repository.findByVehicleType(
      organizationId,
      vehicleTypeId,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe la tarifa "${existing.name}" para el mismo tipo de vehículo.`,
      );
    }
  }

  private async assertValidVehicleType(
    organizationId: string,
    vehicleTypeId: string,
  ) {
    const vehicleType = await this.prisma.parameter.findFirst({
      where: {
        id: vehicleTypeId,
        organizationId,
        deletedAt: null,
        parameterType: { code: WASTE_REQUEST_CATALOG_CODES.vehicleType },
      },
      select: { id: true },
    });
    if (!vehicleType) {
      throw new BadRequestException('Tipo de vehículo no válido.');
    }
  }
}
