import type { TariffStatus } from '@prisma/client';

export interface Tariff {
  id: string;
  organizationId: string;
  name: string;
  value: number;
  annualIncreasePercent: number;
  status: TariffStatus;
  expiresAt: Date | null;
  vehicleTypeId: string | null;
  wasteTypeId: string | null;
  tratamientoId: string | null;
  valueUpdatedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ClientTariffAssignment {
  id: string;
  clientId: string;
  tariffId: string;
  negotiatedValue: number | null;
  validFrom: Date | null;
  validUntil: Date | null;
  createdAt: Date;
  updatedAt: Date;
  tariff: Tariff;
}
