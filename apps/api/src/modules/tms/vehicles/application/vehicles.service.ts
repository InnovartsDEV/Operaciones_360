import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  normalizeInternalCode,
  normalizePlate,
  type CreateVehicle,
  type FleetOwnerFilter,
  type UpdateVehicle,
  VEHICLE_TARE_REQUIRED_MESSAGE,
  vehicleIdentityError,
  vehicleNeedsTare,
} from '@repo/shared';
import { isUniqueViolation } from '../../domain/unique-violation';
import {
  VEHICLE_REPOSITORY,
  type VehicleRepositoryPort,
} from '../domain/ports/vehicle.repository.port';

@Injectable()
export class VehiclesService {
  constructor(
    @Inject(VEHICLE_REPOSITORY)
    private readonly vehicleRepository: VehicleRepositoryPort,
  ) {}

  private duplicatePlateMessage(plate: string) {
    return `Ya existe un vehículo con la placa "${plate}".`;
  }

  private assertIdentity(identity: Parameters<typeof vehicleIdentityError>[0]) {
    const message = vehicleIdentityError(identity);
    if (message) throw new BadRequestException(message);
  }

  private async assertUniquePlate(
    organizationId: string,
    plate: string,
    excludeId?: string,
  ) {
    const existing = await this.vehicleRepository.findByPlate(
      organizationId,
      plate,
    );
    if (existing && existing.id !== excludeId) {
      const suffix = existing.isActive
        ? ''
        : ' Está inactivo; reactívalo en lugar de crear uno nuevo.';
      throw new ConflictException(
        `${this.duplicatePlateMessage(plate)}${suffix}`,
      );
    }
  }

  private async resolveAxleConfiguration(
    organizationId: string,
    axleConfigurationId: string,
    vehicleTypeId?: string | null,
  ) {
    const axle = await this.vehicleRepository.findAxleConfiguration(
      organizationId,
      axleConfigurationId,
    );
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
    return axle;
  }

  private duplicateMessage(plate: string | null, internalCode: string | null) {
    return internalCode
      ? `Ya existe un vehículo o equipo con la placa o el código interno "${internalCode}".`
      : this.duplicatePlateMessage(plate ?? '');
  }

  private async resolveVehicleType(
    organizationId: string,
    required: boolean,
    axleConfigurationId: string | null | undefined,
    vehicleTypeId: string | null | undefined,
  ) {
    if (axleConfigurationId) {
      const axle = await this.resolveAxleConfiguration(
        organizationId,
        axleConfigurationId,
        vehicleTypeId,
      );
      return axle.vehicleTypeId;
    }
    if (required) {
      throw new BadRequestException('Selecciona una configuración de ejes.');
    }
    return vehicleTypeId ?? null;
  }

  isWeighingEnabled(organizationId: string) {
    return this.vehicleRepository.isWeighingEnabled(organizationId);
  }

  async create(organizationId: string, input: CreateVehicle) {
    const weighingEnabled = await this.isWeighingEnabled(organizationId);
    const dto: CreateVehicle = weighingEnabled
      ? input
      : { ...input, axleConfigurationId: null, tareWeight: null };
    const kind = dto.kind ?? 'VEHICLE';
    const weighingRequired = weighingEnabled && kind === 'VEHICLE';
    if (weighingRequired && vehicleNeedsTare(dto)) {
      throw new BadRequestException(VEHICLE_TARE_REQUIRED_MESSAGE);
    }
    const plate = normalizePlate(dto.plate ?? '') || null;
    const internalCode = normalizeInternalCode(dto.internalCode);
    this.assertIdentity({ kind, plate, internalCode });
    if (plate) await this.assertUniquePlate(organizationId, plate);
    const vehicleTypeId = await this.resolveVehicleType(
      organizationId,
      weighingRequired,
      dto.axleConfigurationId,
      dto.vehicleTypeId,
    );
    try {
      return await this.vehicleRepository.create(organizationId, {
        ...dto,
        kind,
        plate,
        internalCode,
        vehicleTypeId,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(this.duplicateMessage(plate, internalCode));
      }
      throw error;
    }
  }

  findAll(organizationId: string, owner: FleetOwnerFilter = 'all') {
    return this.vehicleRepository.findAll(organizationId, owner);
  }

  private async findOwned(id: string, organizationId: string) {
    const vehicle = await this.vehicleRepository.findById(id);

    if (!vehicle || vehicle.organizationId !== organizationId) {
      throw new NotFoundException('Vehicle not found');
    }

    return vehicle;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(id: string, organizationId: string, input: UpdateVehicle) {
    const current = await this.findOwned(id, organizationId);
    const weighingEnabled = await this.isWeighingEnabled(organizationId);
    const dto: UpdateVehicle = { ...input };
    if (!weighingEnabled) {
      delete dto.axleConfigurationId;
      delete dto.tareWeight;
      delete dto.requiresExitWeighing;
    }
    const kind = dto.kind ?? current.kind;
    const weighingRequired = weighingEnabled && kind === 'VEHICLE';
    if (
      weighingRequired &&
      vehicleNeedsTare({
        tareWeight:
          dto.tareWeight !== undefined ? dto.tareWeight : current.tareWeight,
      })
    ) {
      throw new BadRequestException(VEHICLE_TARE_REQUIRED_MESSAGE);
    }
    const changes: UpdateVehicle = { ...dto };
    if (dto.axleConfigurationId) {
      const axle = await this.resolveAxleConfiguration(
        organizationId,
        dto.axleConfigurationId,
        dto.vehicleTypeId,
      );
      changes.vehicleTypeId = axle.vehicleTypeId;
    } else if (
      weighingRequired &&
      (dto.axleConfigurationId === null ||
        (kind !== current.kind && !current.axleConfigurationId))
    ) {
      throw new BadRequestException('Selecciona una configuración de ejes.');
    } else if (
      dto.vehicleTypeId !== undefined &&
      dto.vehicleTypeId !== current.vehicleTypeId
    ) {
      if (weighingRequired) {
        throw new BadRequestException(
          'Selecciona una configuración de ejes del nuevo tipo de vehículo.',
        );
      }
      changes.axleConfigurationId = null;
    }
    if (dto.internalCode !== undefined) {
      changes.internalCode = normalizeInternalCode(dto.internalCode);
    } else if (kind === 'VEHICLE' && current.internalCode) {
      changes.internalCode = null;
    }
    const plate =
      dto.plate !== undefined
        ? normalizePlate(dto.plate ?? '') || null
        : current.plate;
    const internalCode =
      changes.internalCode !== undefined
        ? changes.internalCode
        : current.internalCode;
    this.assertIdentity({ kind, plate, internalCode });
    if (dto.plate !== undefined) {
      if (plate && plate !== normalizePlate(current.plate ?? '')) {
        await this.assertUniquePlate(organizationId, plate, id);
      }
      changes.plate = plate;
    }
    try {
      return await this.vehicleRepository.update(id, changes);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          this.duplicateMessage(plate, changes.internalCode ?? null),
        );
      }
      throw error;
    }
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.vehicleRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, isActive: boolean) {
    await this.findOwned(id, organizationId);
    return this.vehicleRepository.setActive(id, isActive);
  }
}
