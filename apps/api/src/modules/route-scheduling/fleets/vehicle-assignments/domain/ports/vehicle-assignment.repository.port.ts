import type {
  CreateVehicleAssignment,
  UpdateVehicleAssignment,
} from '@repo/shared';
import type { VehicleAssignment } from '../entities/vehicle-assignment.entity';

export const VEHICLE_ASSIGNMENT_REPOSITORY = Symbol(
  'VEHICLE_ASSIGNMENT_REPOSITORY',
);

export interface VehicleAssignmentRepositoryPort {
  create(
    organizationId: string,
    dto: CreateVehicleAssignment,
  ): Promise<VehicleAssignment>;
  findAll(organizationId: string): Promise<VehicleAssignment[]>;
  findById(id: string): Promise<VehicleAssignment | null>;
  findByDriverAndVehicle(
    driverId: string,
    vehicleId: string,
  ): Promise<VehicleAssignment | null>;
  findActiveByVehicleId(
    organizationId: string,
    vehicleId: string,
  ): Promise<VehicleAssignment[]>;
  update(id: string, dto: UpdateVehicleAssignment): Promise<VehicleAssignment>;
  setActive(id: string, isActive: boolean): Promise<VehicleAssignment>;
  remove(id: string): Promise<VehicleAssignment>;
}
