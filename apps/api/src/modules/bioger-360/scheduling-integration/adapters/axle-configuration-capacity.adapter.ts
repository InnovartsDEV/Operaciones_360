import { Injectable } from '@nestjs/common';
import { vehicleCapacityKg } from '@repo/shared';
import { isModuleEnabled } from '../../../../lib/organization-modules';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import type { Vehicle } from '../../../route-scheduling/vehicles/domain/entities/vehicle.entity';
import type {
  VehicleCapacity,
  VehicleCapacityPort,
} from '../../../route-scheduling/domain/ports/vehicle-capacity.port';

@Injectable()
export class AxleConfigurationCapacityAdapter implements VehicleCapacityPort {
  constructor(private readonly prisma: PrismaService) {}

  async getMaxCapacity(vehicle: Vehicle): Promise<VehicleCapacity | null> {
    if (!vehicle.axleConfigurationId && vehicle.capacityKg === null) {
      return null;
    }
    const axle = vehicle.axleConfigurationId
      ? await this.prisma.axleConfiguration.findFirst({
          where: { id: vehicle.axleConfigurationId, deletedAt: null },
          select: { pesoMaximoKg: true },
        })
      : null;
    const value = vehicleCapacityKg(
      {
        capacityKg: vehicle.capacityKg,
        axleConfiguration: {
          pesoMaximoKg: axle?.pesoMaximoKg ? Number(axle.pesoMaximoKg) : null,
        },
      },
      await isModuleEnabled(this.prisma, vehicle.organizationId, 'WEIGHING'),
    );
    if (value === null) return null;

    const kg = await this.prisma.parameter.findFirst({
      where: {
        organizationId: vehicle.organizationId,
        code: 'KG',
        parameterType: { code: 'UNIDAD_MEDIDA' },
      },
      select: { id: true },
    });

    return {
      value,
      unit: 'kg',
      unitId: kg?.id ?? null,
    };
  }
}
