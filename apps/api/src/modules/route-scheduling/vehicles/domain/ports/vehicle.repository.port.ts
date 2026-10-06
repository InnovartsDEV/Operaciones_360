import type {
  CreateVehicle,
  UpdateVehicle,
  VehicleDocumentType,
} from '@repo/shared';
import type { Vehicle } from '../entities/vehicle.entity';
import type { StoredVehicleDocument } from '../vehicle-documents';

export const VEHICLE_REPOSITORY = Symbol('VEHICLE_REPOSITORY');

export interface VehicleDocumentChange {
  vehicle: Vehicle;
  previous: StoredVehicleDocument | null;
}

export interface VehicleRepositoryPort {
  create(organizationId: string, dto: CreateVehicle): Promise<Vehicle>;
  findAll(organizationId: string): Promise<Vehicle[]>;
  findById(id: string): Promise<Vehicle | null>;
  findByPlate(organizationId: string, plate: string): Promise<Vehicle | null>;
  update(id: string, dto: UpdateVehicle): Promise<Vehicle>;
  setActive(id: string, isActive: boolean): Promise<Vehicle>;
  remove(id: string): Promise<Vehicle>;
  setDocument(
    id: string,
    type: VehicleDocumentType,
    document: StoredVehicleDocument,
  ): Promise<VehicleDocumentChange | null>;
  removeDocument(
    id: string,
    type: VehicleDocumentType,
  ): Promise<VehicleDocumentChange | null>;
}
