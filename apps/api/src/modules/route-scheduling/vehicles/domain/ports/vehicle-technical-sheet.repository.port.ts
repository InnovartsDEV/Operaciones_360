import type { VehicleTechnicalSheetValues } from '@repo/shared';
import type {
  StoredVehicleRegistrationCard,
  VehicleTechnicalSheet,
} from '../entities/vehicle-technical-sheet.entity';

export const VEHICLE_TECHNICAL_SHEET_REPOSITORY = Symbol(
  'VEHICLE_TECHNICAL_SHEET_REPOSITORY',
);

export interface UpsertVehicleTechnicalSheetInput {
  organizationId: string;
  vehicleId: string;
  values: VehicleTechnicalSheetValues;
  extractedByOcr: boolean;
  updatedByUserId: string | null;
  card: StoredVehicleRegistrationCard | null;
}

export interface VehicleTechnicalSheetChange {
  sheet: VehicleTechnicalSheet;
  previousCard: StoredVehicleRegistrationCard | null;
}

export interface VehicleTechnicalSheetRepositoryPort {
  findByVehicle(vehicleId: string): Promise<VehicleTechnicalSheet | null>;
  upsert(
    input: UpsertVehicleTechnicalSheetInput,
  ): Promise<VehicleTechnicalSheetChange>;
  clearCard(
    vehicleId: string,
    updatedByUserId: string | null,
  ): Promise<VehicleTechnicalSheetChange | null>;
}
