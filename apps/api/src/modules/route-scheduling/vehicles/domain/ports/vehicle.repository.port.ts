import type { CreateVehicle, UpdateVehicle } from '@repo/shared';
import type { Vehicle } from '../entities/vehicle.entity';

export const VEHICLE_REPOSITORY = Symbol('VEHICLE_REPOSITORY');

export interface VehicleRepositoryPort {
  create(organizationId: string, dto: CreateVehicle): Promise<Vehicle>;
  findAll(organizationId: string): Promise<Vehicle[]>;
  findById(id: string): Promise<Vehicle | null>;
  update(id: string, dto: UpdateVehicle): Promise<Vehicle>;
  setActive(id: string, isActive: boolean): Promise<Vehicle>;
  remove(id: string): Promise<Vehicle>;
}
