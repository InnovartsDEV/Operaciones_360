import type { TariffStatus } from '@prisma/client';

export type CodeNameRef = { id: string; code: string; name: string };

export interface TarifaResiduo {
  id: string;
  organizationId: string;
  name: string;
  wasteTypeId: string;
  tratamientoId: string | null;
  measurementUnitId: string;
  value: number;
  annualIncreasePercent: number;
  status: TariffStatus;
  expiresAt: Date | null;
  valueUpdatedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  wasteType: CodeNameRef | null;
  tratamiento: CodeNameRef | null;
  measurementUnit: CodeNameRef | null;
  disposalSite: CodeNameRef | null;
}

export interface TarifaVehiculo {
  id: string;
  organizationId: string;
  name: string;
  vehicleTypeId: string;
  value: number;
  annualIncreasePercent: number;
  status: TariffStatus;
  expiresAt: Date | null;
  valueUpdatedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  vehicleType: CodeNameRef | null;
}

export interface ClienteTarifaResiduo {
  id: string;
  clientId: string;
  tarifaResiduoId: string;
  negotiatedValue: number | null;
  validFrom: Date | null;
  validUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ClienteTarifaVehiculo {
  id: string;
  clientId: string;
  tarifaVehiculoId: string;
  negotiatedValue: number | null;
  validFrom: Date | null;
  validUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type ClienteTarifaResiduoWithTarifa = ClienteTarifaResiduo & {
  tarifaResiduo: TarifaResiduo;
};

export type ClienteTarifaVehiculoWithTarifa = ClienteTarifaVehiculo & {
  tarifaVehiculo: TarifaVehiculo;
};
