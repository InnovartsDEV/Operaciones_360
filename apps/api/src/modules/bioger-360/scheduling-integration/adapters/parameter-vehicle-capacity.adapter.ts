import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import type { Vehicle } from '../../../route-scheduling/vehicles/domain/entities/vehicle.entity';
import type {
  VehicleCapacity,
  VehicleCapacityPort,
} from '../../../route-scheduling/domain/ports/vehicle-capacity.port';

const MAX_CAPACITY_ATTRIBUTE_KEY = 'capacidad_maxima';
const MAX_CAPACITY_UNIT_ATTRIBUTE_KEY = 'capacidadMaximaUnidadId';

@Injectable()
export class ParameterVehicleCapacityAdapter implements VehicleCapacityPort {
  constructor(private readonly prisma: PrismaService) {}

  async getMaxCapacity(vehicle: Vehicle): Promise<VehicleCapacity | null> {
    if (!vehicle.vehicleTypeId) return null;
    const parameter = await this.prisma.parameter.findUnique({
      where: { id: vehicle.vehicleTypeId },
    });
    const attrs = parameter?.attributes as Record<string, unknown> | undefined;
    const raw = attrs?.[MAX_CAPACITY_ATTRIBUTE_KEY];
    if (typeof raw !== 'number') return null;

    const unitId = attrs?.[MAX_CAPACITY_UNIT_ATTRIBUTE_KEY];
    let unit: string | null = null;
    let resolvedUnitId: string | null = null;
    if (typeof unitId === 'string' && unitId) {
      const unitParameter = await this.prisma.parameter.findUnique({
        where: { id: unitId },
      });
      unit = unitParameter?.name ?? null;
      resolvedUnitId = unitParameter ? unitId : null;
    }

    return { value: raw, unit, unitId: resolvedUnitId };
  }
}
