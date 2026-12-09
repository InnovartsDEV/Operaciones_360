import type { Prisma } from '@prisma/client';
import type { CodeNameRef } from '../entities/tarifa.entity';

export const TARIFF_EXTENSION = Symbol('TARIFF_EXTENSION');

export type TariffTreatmentPair = { treatmentId: string; itemTypeId: string };

export interface TariffExtensionPort {
  readonly include: Prisma.TariffInclude;
  readonly treatmentSelect: Prisma.TariffSelect;
  readonly keys: readonly string[];
  treatmentIdOf(row: object): string | null;
  treatmentOf(row: object): CodeNameRef | null;
  whereTreatment(
    treatmentId: string | null | undefined,
  ): Prisma.TariffWhereInput;
  create(
    treatmentId: string | null | undefined,
  ): Partial<Prisma.TariffUncheckedCreateInput>;
  update(
    treatmentId: string | null | undefined,
  ): Partial<Prisma.TariffUncheckedUpdateInput>;
  disposalSites(
    pairs: readonly TariffTreatmentPair[],
  ): Promise<Map<string, CodeNameRef | null>>;
}

export const tariffPairKey = (treatmentId: string, itemTypeId: string) =>
  `${treatmentId}:${itemTypeId}`;
