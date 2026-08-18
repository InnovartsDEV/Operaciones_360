import { Injectable } from '@nestjs/common';
import type { CreateVehicle, UpdateVehicle } from '@repo/shared';
import { PrismaService } from '../../../../prisma/prisma.service';
import { Vehicle } from '../../domain/entities/vehicle.entity';
import { VehicleRepositoryPort } from '../../domain/ports/vehicle.repository.port';

@Injectable()
export class PrismaVehicleRepository implements VehicleRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  create(organizationId: string, dto: CreateVehicle): Promise<Vehicle> {
    return this.prisma.vehicle.create({
      data: {
        organizationId,
        plate: dto.plate,
        name: dto.name ?? null,
        vehicleTypeId: dto.vehicleTypeId ?? null,
      },
    });
  }

  findAll(organizationId: string): Promise<Vehicle[]> {
    return this.prisma.vehicle.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<Vehicle | null> {
    return this.prisma.vehicle.findUnique({ where: { id, deletedAt: null } });
  }

  update(id: string, dto: UpdateVehicle): Promise<Vehicle> {
    return this.prisma.vehicle.update({
      where: { id },
      data: {
        plate: dto.plate,
        name: dto.name,
        vehicleTypeId: dto.vehicleTypeId,
      },
    });
  }

  setActive(id: string, isActive: boolean): Promise<Vehicle> {
    return this.prisma.vehicle.update({ where: { id }, data: { isActive } });
  }

  remove(id: string): Promise<Vehicle> {
    return this.prisma.vehicle.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
