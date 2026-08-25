export interface VehicleAssignment {
  id: string;
  organizationId: string;
  driverId: string;
  vehicleId: string;
  isActive: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
