import type { DisposalTrip } from './entities/disposal-trip.entity';
import { roundWeight } from './weighing-rules';

export type AllocationAdjustmentInput = {
  entryId: string;
  allocatedKg: number;
};

export type AllocationAdjustmentChange = {
  entryId: string;
  clientId: string | null;
  wasteTypeId: string;
  declaredKg: number | null;
  previousAllocatedNetWeight: number | null;
  allocatedNetWeight: number;
};

export type AllocationAdjustmentIssue =
  | { kind: 'TRIP_NOT_FINALIZED' }
  | { kind: 'NET_WEIGHT_MISSING' }
  | { kind: 'NO_ENTRIES' }
  | { kind: 'UNKNOWN_ENTRY'; entryId: string }
  | { kind: 'DUPLICATE_ENTRY'; entryId: string }
  | { kind: 'INVALID_KG'; entryId: string }
  | { kind: 'MISSING_ENTRY'; entryId: string }
  | { kind: 'SUM_MISMATCH'; expectedKg: number; actualKg: number }
  | { kind: 'NO_CHANGES' };

export type AllocationAdjustmentPlan =
  | { ok: true; changes: AllocationAdjustmentChange[] }
  | { ok: false; issue: AllocationAdjustmentIssue };

function fail(issue: AllocationAdjustmentIssue): AllocationAdjustmentPlan {
  return { ok: false, issue };
}

function toCents(kg: number): number {
  return Math.round(kg * 100);
}

export function planAllocationAdjustment(
  trip: DisposalTrip,
  inputs: AllocationAdjustmentInput[],
): AllocationAdjustmentPlan {
  if (trip.status !== 'FINALIZADO') return fail({ kind: 'TRIP_NOT_FINALIZED' });
  if (trip.netWeight === null) return fail({ kind: 'NET_WEIGHT_MISSING' });
  if (trip.entries.length === 0) return fail({ kind: 'NO_ENTRIES' });

  const entryIds = new Set(trip.entries.map((entry) => entry.id));
  const allocated = new Map<string, number>();
  for (const input of inputs) {
    if (!entryIds.has(input.entryId)) {
      return fail({ kind: 'UNKNOWN_ENTRY', entryId: input.entryId });
    }
    if (allocated.has(input.entryId)) {
      return fail({ kind: 'DUPLICATE_ENTRY', entryId: input.entryId });
    }
    const kg = Number.isFinite(input.allocatedKg)
      ? roundWeight(input.allocatedKg)
      : 0;
    if (kg <= 0) return fail({ kind: 'INVALID_KG', entryId: input.entryId });
    allocated.set(input.entryId, kg);
  }

  const missing = trip.entries.find((entry) => !allocated.has(entry.id));
  if (missing) return fail({ kind: 'MISSING_ENTRY', entryId: missing.id });

  const totalCents = [...allocated.values()].reduce(
    (sum, kg) => sum + toCents(kg),
    0,
  );
  const netCents = toCents(trip.netWeight);
  if (totalCents !== netCents) {
    return fail({
      kind: 'SUM_MISMATCH',
      expectedKg: netCents / 100,
      actualKg: totalCents / 100,
    });
  }

  const unchanged = trip.entries.every(
    (entry) =>
      entry.allocatedNetWeight !== null &&
      toCents(entry.allocatedNetWeight) === toCents(allocated.get(entry.id)!),
  );
  if (unchanged) return fail({ kind: 'NO_CHANGES' });

  return {
    ok: true,
    changes: trip.entries.map((entry) => ({
      entryId: entry.id,
      clientId: entry.clientId,
      wasteTypeId: entry.wasteTypeId,
      declaredKg: entry.declaredKg,
      previousAllocatedNetWeight: entry.allocatedNetWeight,
      allocatedNetWeight: allocated.get(entry.id)!,
    })),
  };
}
