import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type { Vehicle } from '../../../route-scheduling/vehicles/domain/entities/vehicle.entity';
import type {
  VehicleCapacity,
  VehicleCapacityPort,
} from '../../../route-scheduling/domain/ports/vehicle-capacity.port';

@Injectable()
export class AxleConfigurationCapacityAdapter implements VehicleCapacityPort {
  constructor(private readonly prisma: PrismaService) {}

  async getMaxCapacity(vehicle: Vehicle): Promise<VehicleCapacity | null> {
    if (!vehicle.axleConfigurationId) return null;
    const axle = await this.prisma.axleConfiguration.findFirst({
      where: { id: vehicle.axleConfigurationId, deletedAt: null },
      select: { pesoMaximoKg: true },
    });
    if (!axle || axle.pesoMaximoKg === null) return null;

    const kg = await this.prisma.parameter.findFirst({
      where: {
        organizationId: vehicle.organizationId,
        code: 'KG',
        parameterType: { code: 'UNIDAD_MEDIDA' },
      },
      select: { id: true },
    });

    return {
      value: Number(axle.pesoMaximoKg),
      unit: 'kg',
      unitId: kg?.id ?? null,
    };
  }
}
