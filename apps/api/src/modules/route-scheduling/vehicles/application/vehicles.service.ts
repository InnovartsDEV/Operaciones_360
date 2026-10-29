import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  normalizePlate,
  type CreateVehicle,
  type FleetOwnerFilter,
  type UpdateVehicle,
  VEHICLE_TARE_REQUIRED_MESSAGE,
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

  private requirePlate(rawPlate: string) {
    const plate = normalizePlate(rawPlate);
    if (!plate) {
      throw new BadRequestException('La placa es obligatoria.');
    }
    return plate;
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

  async create(organizationId: string, dto: CreateVehicle) {
    if (vehicleNeedsTare(dto)) {
      throw new BadRequestException(VEHICLE_TARE_REQUIRED_MESSAGE);
    }
    const plate = this.requirePlate(dto.plate);
    await this.assertUniquePlate(organizationId, plate);
    const axle = await this.resolveAxleConfiguration(
      organizationId,
      dto.axleConfigurationId,
      dto.vehicleTypeId,
    );
    try {
      return await this.vehicleRepository.create(organizationId, {
        ...dto,
        plate,
        vehicleTypeId: axle.vehicleTypeId,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(this.duplicatePlateMessage(plate));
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

  async update(id: string, organizationId: string, dto: UpdateVehicle) {
    const current = await this.findOwned(id, organizationId);
    if (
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
      dto.vehicleTypeId !== undefined &&
      dto.vehicleTypeId !== current.vehicleTypeId
    ) {
      throw new BadRequestException(
        'Selecciona una configuración de ejes del nuevo tipo de vehículo.',
      );
    }
    if (dto.plate === undefined) {
      return this.vehicleRepository.update(id, changes);
    }
    const plate = this.requirePlate(dto.plate);
    if (plate !== normalizePlate(current.plate)) {
      await this.assertUniquePlate(organizationId, plate, id);
    }
    try {
      return await this.vehicleRepository.update(id, { ...changes, plate });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(this.duplicatePlateMessage(plate));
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
