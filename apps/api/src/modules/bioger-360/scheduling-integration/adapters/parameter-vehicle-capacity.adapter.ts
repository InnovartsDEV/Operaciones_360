import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type { Vehicle } from '../../../route-scheduling/vehicles/domain/entities/vehicle.entity';
import type { VehicleCapacityPort } from '../../../route-scheduling/domain/ports/vehicle-capacity.port';

const MAX_CAPACITY_ATTRIBUTE_KEY = 'capacidad_maxima';

@Injectable()
export class ParameterVehicleCapacityAdapter implements VehicleCapacityPort {
  constructor(private readonly prisma: PrismaService) {}

  async getMaxCapacity(vehicle: Vehicle): Promise<number | null> {
    if (!vehicle.vehicleTypeId) return null;
    const parameter = await this.prisma.parameter.findUnique({
      where: { id: vehicle.vehicleTypeId },
    });
    const attrs = parameter?.attributes as Record<string, unknown> | undefined;
    const raw = attrs?.[MAX_CAPACITY_ATTRIBUTE_KEY];
    return typeof raw === 'number' ? raw : null;
  }
}
