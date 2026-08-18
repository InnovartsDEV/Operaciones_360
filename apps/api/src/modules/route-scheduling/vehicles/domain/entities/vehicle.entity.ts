export interface Vehicle {
  id: string;
  organizationId: string;
  plate: string;
  name: string | null;
  vehicleTypeId: string | null;
  isActive: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
