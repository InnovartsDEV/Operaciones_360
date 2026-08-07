import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { TariffStatus } from '@prisma/client';
import type {
  AssignClientTariff,
  CreateTariff,
  UpdateTariff,
} from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { ClientsService } from '../../clients/application/clients.service';
import { ParametersService } from '../../../parameters/application/parameters.service';
import { ParameterTypesService } from '../../../parameters/application/parameter-types.service';
import {
  TARIFF_REPOSITORY,
  type TariffRepositoryPort,
} from '../domain/ports/tariff.repository.port';

const MAX_LIMIT = 100;

@Injectable()
export class TariffsService {
  constructor(
    @Inject(TARIFF_REPOSITORY)
    private readonly tariffRepository: TariffRepositoryPort,
    private readonly clientsService: ClientsService,
    private readonly parameterTypesService: ParameterTypesService,
    private readonly parametersService: ParametersService,
  ) {}

  async create(organizationId: string, dto: CreateTariff) {
    await this.assertUniqueName(organizationId, dto.name);
    if (dto.vehicleTypeId) {
      await this.assertValidVehicleType(organizationId, dto.vehicleTypeId);
    }
    return this.tariffRepository.create(organizationId, dto);
  }

  private async assertUniqueName(
    organizationId: string,
    name: string,
    excludeId?: string,
  ) {
    const existing = await this.tariffRepository.findByName(
      organizationId,
      name,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe una tarifa con el nombre "${name}".`,
      );
    }
  }

  private async assertValidVehicleType(
    organizationId: string,
    vehicleTypeId: string,
  ) {
    const types = await this.parameterTypesService.findAll(organizationId);
    const vehicleType = types.find(
      (t) => t.code === WASTE_REQUEST_CATALOG_CODES.vehicleType,
    );
    const parameters = vehicleType
      ? await this.parametersService.findAll(organizationId, vehicleType.id)
      : [];
    if (!parameters.some((p) => p.id === vehicleTypeId)) {
      throw new BadRequestException('Tipo de vehículo no válido.');
    }
  }

  findAll(
    organizationId: string,
    search?: string,
    limit?: number,
    offset?: number,
  ) {
    return this.tariffRepository.findAll(organizationId, {
      search,
      limit: limit === undefined ? undefined : Math.min(limit, MAX_LIMIT),
      offset: offset ?? 0,
    });
  }

  private async findOwned(id: string, organizationId: string) {
    const tariff = await this.tariffRepository.findById(id);
    if (!tariff || tariff.organizationId !== organizationId) {
      throw new NotFoundException('Tariff not found');
    }
    return tariff;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateTariff) {
    await this.findOwned(id, organizationId);
    if (dto.name) {
      await this.assertUniqueName(organizationId, dto.name, id);
    }
    if (dto.vehicleTypeId) {
      await this.assertValidVehicleType(organizationId, dto.vehicleTypeId);
    }
    return this.tariffRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.tariffRepository.remove(id);
  }

  async setStatus(id: string, organizationId: string, status: TariffStatus) {
    await this.findOwned(id, organizationId);
    return this.tariffRepository.setStatus(id, status);
  }

  // --- Consumed by waste-requests (server-side, never trusts the client) -

  findSelectable(organizationId: string, clientId: string | null) {
    return this.tariffRepository.findSelectable(organizationId, clientId);
  }

  // --- Client assignment --------------------------------------------------

  async listByClient(clientId: string, organizationId: string) {
    await this.clientsService.findOne(clientId, organizationId);
    return this.tariffRepository.listByClient(clientId);
  }

  async assignToClient(
    clientId: string,
    organizationId: string,
    dto: AssignClientTariff,
  ) {
    await this.clientsService.findOne(clientId, organizationId);
    await this.findOwned(dto.tariffId, organizationId);
    return this.tariffRepository.assignToClient(clientId, dto);
  }

  async unassignFromClient(
    clientId: string,
    tariffId: string,
    organizationId: string,
  ) {
    await this.clientsService.findOne(clientId, organizationId);
    await this.findOwned(tariffId, organizationId);
    const assignment = await this.tariffRepository.findAssignment(
      clientId,
      tariffId,
    );
    if (!assignment) {
      throw new NotFoundException('Client tariff assignment not found');
    }
    return this.tariffRepository.unassignFromClient(clientId, tariffId);
  }
}
