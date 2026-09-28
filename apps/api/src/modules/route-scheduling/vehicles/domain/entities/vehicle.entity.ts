import type { StoredVehicleDocuments } from '../vehicle-documents';

export interface Vehicle {
  id: string;
  organizationId: string;
  plate: string;
  name: string | null;
  vehicleTypeId: string | null;
  isActive: boolean;
  requiresWeighing: boolean;
  documents: StoredVehicleDocuments;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
