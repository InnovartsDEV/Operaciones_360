import type { Vehicle } from '../../vehicles/domain/entities/vehicle.entity';

export const VEHICLE_CAPACITY_PORT = Symbol('VEHICLE_CAPACITY_PORT');

export type VehicleCapacity = {
  value: number;
  unit: string | null;
  unitId: string | null;
};

/**
 * Resolves a vehicle's maximum load capacity. Capacity today is stored as a
 * host-defined parameter attribute, so this stays a port rather than a
 * built-in Vehicle field.
 */
export interface VehicleCapacityPort {
  getMaxCapacity(vehicle: Vehicle): Promise<VehicleCapacity | null>;
}
