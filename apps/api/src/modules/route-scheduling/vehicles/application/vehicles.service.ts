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

  async create(organizationId: string, dto: CreateVehicle) {
    const plate = this.requirePlate(dto.plate);
    await this.assertUniquePlate(organizationId, plate);
    try {
      return await this.vehicleRepository.create(organizationId, {
        ...dto,
        plate,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(this.duplicatePlateMessage(plate));
      }
      throw error;
    }
  }

  findAll(organizationId: string) {
    return this.vehicleRepository.findAll(organizationId);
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
        requiresExitWeighing:
          dto.requiresExitWeighing ?? current.requiresExitWeighing,
        tareWeight:
          dto.tareWeight !== undefined ? dto.tareWeight : current.tareWeight,
      })
    ) {
      throw new BadRequestException(VEHICLE_TARE_REQUIRED_MESSAGE);
    }
    if (dto.plate === undefined) {
      return this.vehicleRepository.update(id, dto);
    }
    const plate = this.requirePlate(dto.plate);
    if (plate !== normalizePlate(current.plate)) {
      await this.assertUniquePlate(organizationId, plate, id);
    }
    try {
      return await this.vehicleRepository.update(id, { ...dto, plate });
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
