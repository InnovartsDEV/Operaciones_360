import { vehicleLabel } from '@repo/shared';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  clientFleetPlateTakenMessage,
  normalizePlate,
  normalizeTypedDocumentNumber,
  type ClientFleet,
  type ClientFleetDriver,
  type ClientFleetVehicle,
  type CreateClientDriver,
  type CreateStaffClientVehicle,
  type UpdateClientDriver,
  type UpdateStaffClientVehicle,
} from '@repo/shared';
import { organizationName } from '../../../../../common/organization/organization-name';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import { isModuleEnabled } from '../../../../../lib/organization-modules';
import { isUniqueViolation } from '../../../domain/unique-violation';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const vehicleInclude = {
  vehicleType: { select: { name: true } },
  axleConfiguration: { select: { designacion: true } },
} satisfies Prisma.VehicleInclude;

type VehicleRow = Prisma.VehicleGetPayload<{ include: typeof vehicleInclude }>;

function toVehicle(row: VehicleRow): ClientFleetVehicle {
  return {
    id: row.id,
    clientId: row.clientId!,
    plate: vehicleLabel(row),
    name: row.name,
    vehicleTypeId: row.vehicleTypeId,
    vehicleTypeName: row.vehicleType?.name ?? null,
    axleConfigurationId: row.axleConfigurationId,
    axleConfigurationName: row.axleConfiguration?.designacion ?? null,
    codigoRunt: row.codigoRunt,
    requiresExitWeighing: row.requiresExitWeighing,
    tareWeight: row.tareWeight === null ? null : Number(row.tareWeight),
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

function toDriver(row: {
  id: string;
  clientId: string | null;
  name: string;
  phone: string | null;
  typeDocument: string;
  numberDocument: string;
  isActive: boolean;
  createdAt: Date;
}): ClientFleetDriver {
  return {
    id: row.id,
    clientId: row.clientId!,
    name: row.name,
    phone: row.phone,
    typeDocument: row.typeDocument,
    numberDocument: row.numberDocument,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class ClientFleetService {
  constructor(private readonly prisma: PrismaService) {}

  private async plateTaken(organizationId: string) {
    return new ConflictException(
      clientFleetPlateTakenMessage(
        await organizationName(this.prisma, organizationId),
      ),
    );
  }

  async getFleet(
    organizationId: string,
    clientId: string,
    onlyActive = false,
  ): Promise<ClientFleet> {
    const [vehicles, drivers] = await Promise.all([
      this.listVehicles(organizationId, clientId, onlyActive),
      this.listDrivers(organizationId, clientId, onlyActive),
    ]);
    return { vehicles, drivers };
  }

  listActiveFleet(organizationId: string, clientId: string) {
    return this.getFleet(organizationId, clientId, true);
  }

  async listVehicles(
    organizationId: string,
    clientId: string,
    onlyActive = false,
  ): Promise<ClientFleetVehicle[]> {
    const rows = await this.prisma.vehicle.findMany({
      where: {
        organizationId,
        clientId,
        deletedAt: null,
        ...(onlyActive ? { isActive: true } : {}),
      },
      orderBy: { createdAt: 'asc' },
      include: vehicleInclude,
    });
    return rows.map(toVehicle);
  }

  async listDrivers(
    organizationId: string,
    clientId: string,
    onlyActive = false,
  ): Promise<ClientFleetDriver[]> {
    const rows = await this.prisma.driver.findMany({
      where: {
        organizationId,
        clientId,
        deletedAt: null,
        ...(onlyActive ? { isActive: true } : {}),
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toDriver);
  }

  async findOwnedVehicle(
    organizationId: string,
    clientId: string,
    vehicleId: string,
  ): Promise<ClientFleetVehicle> {
    return toVehicle(
      await this.requireVehicle(organizationId, clientId, vehicleId),
    );
  }

  async findOwnedDriver(
    organizationId: string,
    clientId: string,
    driverId: string,
  ): Promise<ClientFleetDriver> {
    return toDriver(
      await this.requireDriver(organizationId, clientId, driverId),
    );
  }

  private async requireVehicle(
    organizationId: string,
    clientId: string,
    vehicleId: string,
  ) {
    const row = UUID_PATTERN.test(vehicleId)
      ? await this.prisma.vehicle.findFirst({
          where: { id: vehicleId, organizationId, clientId, deletedAt: null },
          include: vehicleInclude,
        })
      : null;
    if (!row) throw new NotFoundException('Vehículo no encontrado.');
    return row;
  }

  private async requireDriver(
    organizationId: string,
    clientId: string,
    driverId: string,
  ) {
    const row = UUID_PATTERN.test(driverId)
      ? await this.prisma.driver.findFirst({
          where: { id: driverId, organizationId, clientId, deletedAt: null },
        })
      : null;
    if (!row) throw new NotFoundException('Conductor no encontrado.');
    return row;
  }

  private requirePlate(rawPlate: string) {
    const plate = normalizePlate(rawPlate);
    if (!plate) throw new BadRequestException('La placa es obligatoria.');
    return plate;
  }

  private async assertPlateFree(
    organizationId: string,
    plate: string,
    excludeId?: string,
  ) {
    const existing = await this.prisma.vehicle.findFirst({
      where: { organizationId, plate, deletedAt: null },
      select: { id: true },
    });
    if (existing && existing.id !== excludeId) {
      throw await this.plateTaken(organizationId);
    }
  }

  private async withoutWeighingData<T extends UpdateStaffClientVehicle>(
    organizationId: string,
    input: T,
  ): Promise<T> {
    if (await isModuleEnabled(this.prisma, organizationId, 'WEIGHING')) {
      return input;
    }
    const dto = { ...input };
    delete dto.axleConfigurationId;
    delete dto.tareWeight;
    delete dto.requiresExitWeighing;
    return dto;
  }

  private async resolveTypeAndAxle(
    organizationId: string,
    vehicleTypeId: string | null | undefined,
    axleConfigurationId: string | null | undefined,
  ): Promise<{
    vehicleTypeId: string | null;
    axleConfigurationId: string | null;
  }> {
    if (axleConfigurationId) {
      const axle = await this.prisma.axleConfiguration.findFirst({
        where: { id: axleConfigurationId, organizationId, deletedAt: null },
        select: { id: true, vehicleTypeId: true },
      });
      if (!axle) {
        throw new BadRequestException(
          'La configuración de ejes no existe o está eliminada.',
        );
      }
      if (vehicleTypeId && vehicleTypeId !== axle.vehicleTypeId) {
        throw new BadRequestException(
          'La configuración de ejes no pertenece al tipo de vehículo seleccionado.',
        );
      }
      return {
        vehicleTypeId: axle.vehicleTypeId,
        axleConfigurationId: axle.id,
      };
    }
    if (vehicleTypeId) {
      const type = UUID_PATTERN.test(vehicleTypeId)
        ? await this.prisma.parameter.findFirst({
            where: { id: vehicleTypeId, organizationId, deletedAt: null },
            select: { id: true },
          })
        : null;
      if (!type) {
        throw new BadRequestException('El tipo de vehículo no existe.');
      }
      return { vehicleTypeId: type.id, axleConfigurationId: null };
    }
    return { vehicleTypeId: null, axleConfigurationId: null };
  }

  async createVehicle(
    organizationId: string,
    clientId: string,
    input: CreateStaffClientVehicle,
  ): Promise<ClientFleetVehicle> {
    const dto = await this.withoutWeighingData(organizationId, input);
    const plate = this.requirePlate(dto.plate);
    await this.assertPlateFree(organizationId, plate);
    const { vehicleTypeId, axleConfigurationId } =
      await this.resolveTypeAndAxle(
        organizationId,
        dto.vehicleTypeId,
        dto.axleConfigurationId,
      );
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, organizationId },
      select: { requiresExitWeighing: true },
    });
    try {
      const row = await this.prisma.vehicle.create({
        data: {
          organizationId,
          clientId,
          plate,
          name: dto.name || null,
          vehicleTypeId,
          axleConfigurationId,
          codigoRunt: dto.codigoRunt || null,
          requiresExitWeighing:
            dto.requiresExitWeighing ?? client?.requiresExitWeighing ?? true,
          tareWeight: dto.tareWeight ?? null,
        },
        include: vehicleInclude,
      });
      return toVehicle(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw await this.plateTaken(organizationId);
      }
      throw error;
    }
  }

  async updateVehicle(
    organizationId: string,
    clientId: string,
    vehicleId: string,
    input: UpdateStaffClientVehicle,
  ): Promise<ClientFleetVehicle> {
    const dto = await this.withoutWeighingData(organizationId, input);
    const current = await this.requireVehicle(
      organizationId,
      clientId,
      vehicleId,
    );
    const data: Prisma.VehicleUncheckedUpdateInput = {};

    if (dto.plate !== undefined) {
      const plate = this.requirePlate(dto.plate);
      if (plate !== normalizePlate(vehicleLabel(current))) {
        await this.assertPlateFree(organizationId, plate, vehicleId);
      }
      data.plate = plate;
    }
    if (dto.name !== undefined) data.name = dto.name || null;
    if (dto.codigoRunt !== undefined) data.codigoRunt = dto.codigoRunt || null;
    if (dto.requiresExitWeighing !== undefined) {
      data.requiresExitWeighing = dto.requiresExitWeighing;
    }
    if (dto.tareWeight !== undefined) data.tareWeight = dto.tareWeight;

    if (
      dto.vehicleTypeId !== undefined ||
      dto.axleConfigurationId !== undefined
    ) {
      const typeChanged =
        dto.vehicleTypeId !== undefined &&
        dto.vehicleTypeId !== current.vehicleTypeId;
      const nextAxleId =
        dto.axleConfigurationId !== undefined
          ? dto.axleConfigurationId
          : typeChanged
            ? null
            : current.axleConfigurationId;
      const nextTypeId =
        dto.vehicleTypeId !== undefined
          ? dto.vehicleTypeId
          : dto.axleConfigurationId
            ? null
            : current.vehicleTypeId;
      const resolved = await this.resolveTypeAndAxle(
        organizationId,
        nextTypeId,
        nextAxleId,
      );
      data.vehicleTypeId = resolved.vehicleTypeId;
      data.axleConfigurationId = resolved.axleConfigurationId;
    }

    try {
      const row = await this.prisma.vehicle.update({
        where: { id: vehicleId },
        data,
        include: vehicleInclude,
      });
      return toVehicle(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw await this.plateTaken(organizationId);
      }
      throw error;
    }
  }

  async setVehicleActive(
    organizationId: string,
    clientId: string,
    vehicleId: string,
    isActive: boolean,
  ): Promise<ClientFleetVehicle> {
    await this.requireVehicle(organizationId, clientId, vehicleId);
    const row = await this.prisma.vehicle.update({
      where: { id: vehicleId },
      data: { isActive },
      include: vehicleInclude,
    });
    return toVehicle(row);
  }

  private duplicateDriverMessage(typeDocument: string, numberDocument: string) {
    return `Ya existe un conductor con el documento ${typeDocument} ${numberDocument}.`;
  }

  private async assertDriverDocumentFree(
    organizationId: string,
    clientId: string,
    typeDocument: string,
    numberDocument: string,
    excludeId?: string,
  ) {
    const existing = await this.prisma.driver.findFirst({
      where: {
        organizationId,
        clientId,
        typeDocument,
        numberDocument,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        this.duplicateDriverMessage(typeDocument, numberDocument),
      );
    }
  }

  async createDriver(
    organizationId: string,
    clientId: string,
    dto: CreateClientDriver,
  ): Promise<ClientFleetDriver> {
    const numberDocument = normalizeTypedDocumentNumber(
      dto.typeDocument,
      dto.numberDocument,
    );
    await this.assertDriverDocumentFree(
      organizationId,
      clientId,
      dto.typeDocument,
      numberDocument,
    );
    try {
      const row = await this.prisma.driver.create({
        data: {
          organizationId,
          clientId,
          name: dto.name,
          phone: dto.phone || null,
          typeDocument: dto.typeDocument,
          numberDocument,
        },
      });
      return toDriver(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          this.duplicateDriverMessage(dto.typeDocument, numberDocument),
        );
      }
      throw error;
    }
  }

  async updateDriver(
    organizationId: string,
    clientId: string,
    driverId: string,
    dto: UpdateClientDriver,
  ): Promise<ClientFleetDriver> {
    const current = await this.requireDriver(
      organizationId,
      clientId,
      driverId,
    );
    const typeDocument = dto.typeDocument ?? current.typeDocument;
    const numberDocument = normalizeTypedDocumentNumber(
      typeDocument,
      dto.numberDocument ?? current.numberDocument,
    );
    if (
      typeDocument !== current.typeDocument ||
      numberDocument !== current.numberDocument
    ) {
      await this.assertDriverDocumentFree(
        organizationId,
        clientId,
        typeDocument,
        numberDocument,
        driverId,
      );
    }
    try {
      const row = await this.prisma.driver.update({
        where: { id: driverId },
        data: {
          name: dto.name,
          phone: dto.phone === undefined ? undefined : dto.phone || null,
          typeDocument,
          numberDocument,
        },
      });
      return toDriver(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          this.duplicateDriverMessage(typeDocument, numberDocument),
        );
      }
      throw error;
    }
  }

  async setDriverActive(
    organizationId: string,
    clientId: string,
    driverId: string,
    isActive: boolean,
  ): Promise<ClientFleetDriver> {
    await this.requireDriver(organizationId, clientId, driverId);
    const row = await this.prisma.driver.update({
      where: { id: driverId },
      data: { isActive },
    });
    return toDriver(row);
  }
}
