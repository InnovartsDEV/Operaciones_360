import type { VehicleTechnicalSheetValues } from '@repo/shared';

export interface StoredVehicleRegistrationCard {
  storagePath: string;
  fileName: string;
  mimeType: string;
  uploadedAt: Date;
}

export interface VehicleTechnicalSheet extends VehicleTechnicalSheetValues {
  id: string;
  organizationId: string;
  vehicleId: string;
  card: StoredVehicleRegistrationCard | null;
  extractedByOcr: boolean;
  updatedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
