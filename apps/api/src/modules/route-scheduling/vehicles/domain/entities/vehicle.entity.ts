import type { StoredVehicleDocuments } from '../vehicle-documents';

export interface VehicleAxleConfiguration {
  id: string;
  designacion: string;
  numeroEjes: number | null;
  pesoMaximoKg: number | null;
  toleranciaPositivaPct: number | null;
}

export interface Vehicle {
  id: string;
  organizationId: string;
  clientId: string | null;
  plate: string;
  name: string | null;
  codigoRunt: string | null;
  vehicleTypeId: string | null;
  axleConfigurationId: string | null;
  axleConfiguration: VehicleAxleConfiguration | null;
  isActive: boolean;
  requiresExitWeighing: boolean;
  tareWeight: number | null;
  documents: StoredVehicleDocuments;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
