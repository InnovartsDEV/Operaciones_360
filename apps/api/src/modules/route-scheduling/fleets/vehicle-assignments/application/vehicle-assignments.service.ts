import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateVehicleAssignment,
  UpdateVehicleAssignment,
} from '@repo/shared';
import {
  DRIVER_REPOSITORY,
  type DriverRepositoryPort,
} from '../../drivers/domain/ports/driver.repository.port';
import {
  VEHICLE_REPOSITORY,
  type VehicleRepositoryPort,
} from '../../../vehicles/domain/ports/vehicle.repository.port';
import {
  VEHICLE_ASSIGNMENT_REPOSITORY,
  type VehicleAssignmentRepositoryPort,
} from '../domain/ports/vehicle-assignment.repository.port';

@Injectable()
export class VehicleAssignmentsService {
  constructor(
    @Inject(VEHICLE_ASSIGNMENT_REPOSITORY)
    private readonly assignmentRepository: VehicleAssignmentRepositoryPort,
    @Inject(DRIVER_REPOSITORY)
    private readonly driverRepository: DriverRepositoryPort,
    @Inject(VEHICLE_REPOSITORY)
    private readonly vehicleRepository: VehicleRepositoryPort,
  ) {}

  private async assertDriverOwned(driverId: string, organizationId: string) {
    const driver = await this.driverRepository.findById(driverId);
    if (!driver || driver.organizationId !== organizationId) {
      throw new NotFoundException('Driver not found');
    }
  }

  private async assertVehicleOwned(vehicleId: string, organizationId: string) {
    const vehicle = await this.vehicleRepository.findById(vehicleId);
    if (!vehicle || vehicle.organizationId !== organizationId) {
      throw new NotFoundException('Vehicle not found');
    }
  }

  async create(organizationId: string, dto: CreateVehicleAssignment) {
    await this.assertDriverOwned(dto.driverId, organizationId);
    await this.assertVehicleOwned(dto.vehicleId, organizationId);
    return this.assignmentRepository.create(organizationId, dto);
  }

  findAll(organizationId: string) {
    return this.assignmentRepository.findAll(organizationId);
  }

  findActiveByVehicleId(organizationId: string, vehicleId: string) {
    return this.assignmentRepository.findActiveByVehicleId(
      organizationId,
      vehicleId,
    );
  }

  private async findOwned(id: string, organizationId: string) {
    const assignment = await this.assignmentRepository.findById(id);

    if (!assignment || assignment.organizationId !== organizationId) {
      throw new NotFoundException('Vehicle assignment not found');
    }

    return assignment;
  }

  findOne(id: string, organizationId: string) {
    return this.findOwned(id, organizationId);
  }

  async update(
    id: string,
    organizationId: string,
    dto: UpdateVehicleAssignment,
  ) {
    await this.findOwned(id, organizationId);
    if (dto.driverId) {
      await this.assertDriverOwned(dto.driverId, organizationId);
    }
    if (dto.vehicleId) {
      await this.assertVehicleOwned(dto.vehicleId, organizationId);
    }
    return this.assignmentRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.assignmentRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, isActive: boolean) {
    await this.findOwned(id, organizationId);
    return this.assignmentRepository.setActive(id, isActive);
  }
}
