import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { TariffStatus } from '@prisma/client';
import type {
  AssignClienteTarifaResiduo,
  CreateTarifaResiduo,
  UpdateTarifaResiduo,
} from '@repo/shared';
import { WASTE_REQUEST_CATALOG_CODES } from '@repo/shared';
import { PrismaService } from '../../../prisma/prisma.service';
import { ClientsService } from '../../clients/application/clients.service';
import {
  TARIFA_RESIDUO_REPOSITORY,
  type TarifaResiduoRepositoryPort,
  type TarifaResiduoSelectableFilter,
} from '../domain/ports/tarifa-residuo.repository.port';

const MAX_LIMIT = 500;

@Injectable()
export class TarifasResiduoService {
  constructor(
    @Inject(TARIFA_RESIDUO_REPOSITORY)
    private readonly repository: TarifaResiduoRepositoryPort,
    private readonly clientsService: ClientsService,
    private readonly prisma: PrismaService,
  ) {}

  async create(organizationId: string, dto: CreateTarifaResiduo) {
    await this.assertUniqueName(organizationId, dto.name);
    await this.assertValidReferences(
      organizationId,
      dto.wasteTypeId,
      dto.tratamientoId,
      dto.measurementUnitId,
    );
    await this.assertUniqueCombination(
      organizationId,
      dto.wasteTypeId,
      dto.tratamientoId,
      dto.measurementUnitId,
    );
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
      throw new NotFoundException('Tarifa de residuo no encontrada.');
    }
    return tarifa;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, dto: UpdateTarifaResiduo) {
    const existing = await this.findOwned(id, organizationId);
    if (dto.name) {
      await this.assertUniqueName(organizationId, dto.name, id);
    }
    const wasteTypeId = dto.wasteTypeId ?? existing.wasteTypeId;
    const tratamientoId = dto.tratamientoId ?? existing.tratamientoId;
    const measurementUnitId =
      dto.measurementUnitId ?? existing.measurementUnitId;
    if (
      wasteTypeId !== existing.wasteTypeId ||
      tratamientoId !== existing.tratamientoId ||
      measurementUnitId !== existing.measurementUnitId
    ) {
      await this.assertValidReferences(
        organizationId,
        wasteTypeId,
        tratamientoId,
        measurementUnitId,
      );
      await this.assertUniqueCombination(
        organizationId,
        wasteTypeId,
        tratamientoId,
        measurementUnitId,
        id,
      );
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
    filter: TarifaResiduoSelectableFilter = {},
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
    dto: AssignClienteTarifaResiduo,
  ) {
    await this.clientsService.findOne(clientId, organizationId);
    await this.findOwned(dto.tarifaResiduoId, organizationId);
    return this.repository.assignToClient(clientId, dto);
  }

  async unassignFromClient(
    clientId: string,
    tarifaResiduoId: string,
    organizationId: string,
  ) {
    await this.clientsService.findOne(clientId, organizationId);
    await this.findOwned(tarifaResiduoId, organizationId);
    const assignment = await this.repository.findAssignment(
      clientId,
      tarifaResiduoId,
    );
    if (!assignment) {
      throw new NotFoundException(
        'La tarifa de residuo no está asignada al cliente.',
      );
    }
    return this.repository.unassignFromClient(clientId, tarifaResiduoId);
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

  private async assertUniqueCombination(
    organizationId: string,
    wasteTypeId: string,
    tratamientoId: string,
    measurementUnitId: string,
    excludeId?: string,
  ) {
    const existing = await this.repository.findByCombination(
      organizationId,
      wasteTypeId,
      tratamientoId,
      measurementUnitId,
    );
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Ya existe la tarifa "${existing.name}" para el mismo residuo, tratamiento y unidad de medida.`,
      );
    }
  }

  private async assertValidReferences(
    organizationId: string,
    wasteTypeId: string,
    tratamientoId: string,
    measurementUnitId: string,
  ) {
    const [wasteType, tratamiento, unit] = await Promise.all([
      this.prisma.tipoResiduo.findFirst({
        where: { id: wasteTypeId, organizationId, deletedAt: null },
        select: { id: true },
      }),
      this.prisma.tratamiento.findFirst({
        where: { id: tratamientoId, organizationId, deletedAt: null },
        select: { id: true },
      }),
      this.prisma.parameter.findFirst({
        where: {
          id: measurementUnitId,
          organizationId,
          deletedAt: null,
          parameterType: {
            code: WASTE_REQUEST_CATALOG_CODES.measurementUnit,
          },
        },
        select: { id: true },
      }),
    ]);
    if (!wasteType) {
      throw new BadRequestException('Tipo de residuo no válido.');
    }
    if (!tratamiento) {
      throw new BadRequestException('Tratamiento no válido.');
    }
    if (!unit) {
      throw new BadRequestException('Unidad de medida no válida.');
    }
    const pair = await this.prisma.tratamientoTipoResiduo.findUnique({
      where: { tratamientoId_wasteTypeId: { tratamientoId, wasteTypeId } },
      select: { id: true },
    });
    if (!pair) {
      throw new BadRequestException(
        'El tratamiento no está asociado al tipo de residuo seleccionado.',
      );
    }
  }
}
