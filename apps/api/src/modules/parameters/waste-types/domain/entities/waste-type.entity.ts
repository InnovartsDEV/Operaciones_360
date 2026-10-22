export interface WasteTypeEntity {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description: string | null;
  codigoRespel: string | null;
  peligroso: boolean;
  ordinario: boolean;
  defaultMeasurementUnitId: string | null;
  lockMeasurementUnit: boolean;
  active: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
