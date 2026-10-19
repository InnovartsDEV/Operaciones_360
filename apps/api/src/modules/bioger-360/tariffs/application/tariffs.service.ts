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
import { TreatmentsService } from '../../treatments/application/treatments.service';
import {
  TARIFF_REPOSITORY,
  type TariffRepositoryPort,
} from '../domain/ports/tariff.repository.port';

const MAX_LIMIT = 500;

@Injectable()
export class TariffsService {
  constructor(
    @Inject(TARIFF_REPOSITORY)
    private readonly tariffRepository: TariffRepositoryPort,
    private readonly clientsService: ClientsService,
    private readonly parameterTypesService: ParameterTypesService,
    private readonly parametersService: ParametersService,
    private readonly treatmentsService: TreatmentsService,
  ) {}

  async create(organizationId: string, dto: CreateTariff) {
    await this.assertUniqueName(organizationId, dto.name);
    if (dto.vehicleTypeId) {
      await this.assertValidVehicleType(organizationId, dto.vehicleTypeId);
    }
    if (dto.wasteTypeId) {
      await this.assertValidWasteType(organizationId, dto.wasteTypeId);
    }
    if (dto.tratamientoId) {
      await this.assertValidTreatment(organizationId, dto.tratamientoId);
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

  private async assertValidTreatment(
    organizationId: string,
    tratamientoId: string,
  ) {
    await this.treatmentsService.findById(tratamientoId, organizationId);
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
    if (dto.wasteTypeId) {
      await this.assertValidWasteType(organizationId, dto.wasteTypeId);
    }
    if (dto.tratamientoId) {
      await this.assertValidTreatment(organizationId, dto.tratamientoId);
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

  findSelectable(organizationId: string, clientId: string | null) {
    return this.tariffRepository.findSelectable(organizationId, clientId);
  }

  findSelectableByWasteType(
    organizationId: string,
    clientId: string | null,
    wasteTypeId: string,
  ) {
    return this.tariffRepository.findSelectableByWasteType(
      organizationId,
      clientId,
      wasteTypeId,
    );
  }

  findSelectableByTreatments(
    organizationId: string,
    clientId: string | null,
    treatmentIds: string[],
  ) {
    return this.tariffRepository.findSelectableByTreatments(
      organizationId,
      clientId,
      treatmentIds,
    );
  }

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
