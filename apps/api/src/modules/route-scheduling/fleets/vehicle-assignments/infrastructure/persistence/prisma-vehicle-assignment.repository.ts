import { Injectable } from '@nestjs/common';
import type {
  CreateVehicleAssignment,
  UpdateVehicleAssignment,
} from '@repo/shared';
import { PrismaService } from '../../../../../prisma/prisma.service';
import { VehicleAssignment } from '../../domain/entities/vehicle-assignment.entity';
import { VehicleAssignmentRepositoryPort } from '../../domain/ports/vehicle-assignment.repository.port';

@Injectable()
export class PrismaVehicleAssignmentRepository implements VehicleAssignmentRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(
    organizationId: string,
    dto: CreateVehicleAssignment,
  ): Promise<VehicleAssignment> {
    return this.prisma.vehicleAssigned.create({
      data: {
        organizationId,
        driverId: dto.driverId,
        vehicleId: dto.vehicleId,
      },
    });
  }

  findAll(organizationId: string): Promise<VehicleAssignment[]> {
    return this.prisma.vehicleAssigned.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<VehicleAssignment | null> {
    return this.prisma.vehicleAssigned.findUnique({
      where: { id, deletedAt: null },
    });
  }

  findByDriverAndVehicle(
    driverId: string,
    vehicleId: string,
  ): Promise<VehicleAssignment | null> {
    return this.prisma.vehicleAssigned.findFirst({
      where: { driverId, vehicleId, deletedAt: null },
    });
  }

  findActiveByVehicleId(
    organizationId: string,
    vehicleId: string,
  ): Promise<VehicleAssignment[]> {
    return this.prisma.vehicleAssigned.findMany({
      where: { organizationId, vehicleId, isActive: true, deletedAt: null },
    });
  }

  update(id: string, dto: UpdateVehicleAssignment): Promise<VehicleAssignment> {
    return this.prisma.vehicleAssigned.update({
      where: { id },
      data: {
        driverId: dto.driverId,
        vehicleId: dto.vehicleId,
      },
    });
  }

  setActive(id: string, isActive: boolean): Promise<VehicleAssignment> {
    return this.prisma.vehicleAssigned.update({
      where: { id },
      data: { isActive },
    });
  }

  remove(id: string): Promise<VehicleAssignment> {
    return this.prisma.vehicleAssigned.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
