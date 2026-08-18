import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateVehicle, UpdateVehicle } from '@repo/shared';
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

  create(organizationId: string, dto: CreateVehicle) {
    return this.vehicleRepository.create(organizationId, dto);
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
    await this.findOwned(id, organizationId);
    return this.vehicleRepository.update(id, dto);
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
