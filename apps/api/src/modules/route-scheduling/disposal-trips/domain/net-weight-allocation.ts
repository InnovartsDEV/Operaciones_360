import {
  sumToKg,
  type DeclaredKgSource,
  type MeasurementUnitLike,
} from '@repo/shared';
import { roundWeight } from './weighing-rules';

export type DeclaredQuantity = {
  quantity: number;
  measurementUnitId: string | null;
};

export type DeclaredKgInput = {
  discharges: DeclaredQuantity[];
  dischargeSource?: DeclaredKgSource;
  serviceDeclared: DeclaredQuantity | null;
  unitsById: ReadonlyMap<string, MeasurementUnitLike>;
};

export type ResolvedDeclaredKg = { kg: number; source: DeclaredKgSource };

export type AllocationEntry = { id: string; declaredKg: number };

export class MissingDeclaredKgError extends Error {
  constructor() {
    super('Todas las entradas del viaje deben tener kg declarados.');
    this.name = 'MissingDeclaredKgError';
  }
}

function convertibleKg(
  quantities: DeclaredQuantity[],
  unitsById: ReadonlyMap<string, MeasurementUnitLike>,
): number | null {
  if (quantities.length === 0) return null;
  const total = sumToKg(quantities, unitsById);
  if (total.unconvertedCount > 0 || total.kg === null || total.kg <= 0) {
    return null;
  }
  return total.kg;
}

export function suggestDeclaredKg(
  input: DeclaredKgInput,
): ResolvedDeclaredKg | null {
  const fromDriver = convertibleKg(input.discharges, input.unitsById);
  if (fromDriver !== null) {
    return { kg: fromDriver, source: input.dischargeSource ?? 'CONDUCTOR' };
  }
  const fromService = input.serviceDeclared
    ? convertibleKg([input.serviceDeclared], input.unitsById)
    : null;
  if (fromService !== null) return { kg: fromService, source: 'CLIENTE' };
  return null;
}

export function resolveDeclaredKg(
  input: DeclaredKgInput & { operatorKg?: number | null },
): ResolvedDeclaredKg | null {
  const suggestion = suggestDeclaredKg(input);
  const operatorKg =
    input.operatorKg !== null &&
    input.operatorKg !== undefined &&
    Number.isFinite(input.operatorKg) &&
    input.operatorKg > 0
      ? roundWeight(input.operatorKg)
      : null;
  if (operatorKg !== null && operatorKg !== suggestion?.kg) {
    return { kg: operatorKg, source: 'BASCULA' };
  }
  return suggestion;
}

export function allocateNetWeight(
  netWeight: number,
  entries: AllocationEntry[],
): Map<string, number> {
  const allocation = new Map<string, number>();
  if (entries.length === 0) return allocation;
  if (entries.some((entry) => !(entry.declaredKg > 0))) {
    throw new MissingDeclaredKgError();
  }
  const netCents = Math.max(0, Math.round(netWeight * 100));
  const totalDeclared = entries.reduce(
    (sum, entry) => sum + entry.declaredKg,
    0,
  );
  let assigned = 0;
  let largest = entries[0];
  const cents = new Map<string, number>();
  for (const entry of entries) {
    const share = Math.round((netCents * entry.declaredKg) / totalDeclared);
    cents.set(entry.id, share);
    assigned += share;
    if (entry.declaredKg > largest.declaredKg) largest = entry;
  }
  cents.set(largest.id, (cents.get(largest.id) ?? 0) + netCents - assigned);
  for (const entry of entries) {
    allocation.set(entry.id, (cents.get(entry.id) ?? 0) / 100);
  }
  return allocation;
}
