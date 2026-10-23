import type { Vehicle } from '../../vehicles/domain/entities/vehicle.entity';

export const VEHICLE_CAPACITY_PORT = Symbol('VEHICLE_CAPACITY_PORT');

export type VehicleCapacity = {
  value: number;
  unit: string | null;
  unitId: string | null;
};

/**
 * Resolves a vehicle maximum load capacity, taken from the peso maximo (kg)
 * of the vehicle axle configuration.
 */
export interface VehicleCapacityPort {
  getMaxCapacity(vehicle: Vehicle): Promise<VehicleCapacity | null>;
}
