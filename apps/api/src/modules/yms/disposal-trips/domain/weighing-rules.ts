import type { ScheduledService } from '../../../tms/fixed-routes/domain/entities/scheduled-service.entity';

export function roundWeight(value: number): number {
  return Math.round(value * 100) / 100;
}

export function computeNetWeight(entryWeight: number, exitWeight: number) {
  return roundWeight(entryWeight - exitWeight);
}

export function entryKey(scheduledServiceId: string, wasteTypeId: string) {
  return `${scheduledServiceId}:${wasteTypeId}`;
}

export function dischargedWasteTypeIds(service: ScheduledService): string[] {
  return [
    ...new Set((service.result?.discharges ?? []).map((d) => d.wasteTypeId)),
  ];
}

export type CoverageEntry = { scheduledServiceId: string; wasteTypeId: string };

export type CoverageIssue =
  | { kind: 'UNKNOWN_SERVICE'; scheduledServiceId: string }
  | {
      kind: 'UNEXPECTED_WASTE_TYPE';
      scheduledServiceId: string;
      wasteTypeId: string;
    }
  | {
      kind: 'MISSING_WASTE_TYPE';
      scheduledServiceId: string;
      wasteTypeId: string;
    }
  | { kind: 'MISSING_SERVICE'; scheduledServiceId: string };

export function findCoverageIssue(
  services: ScheduledService[],
  entries: CoverageEntry[],
): CoverageIssue | null {
  const byId = new Map(services.map((service) => [service.id, service]));
  for (const entry of entries) {
    const service = byId.get(entry.scheduledServiceId);
    if (!service) {
      return {
        kind: 'UNKNOWN_SERVICE',
        scheduledServiceId: entry.scheduledServiceId,
      };
    }
    const discharged = dischargedWasteTypeIds(service);
    if (discharged.length > 0 && !discharged.includes(entry.wasteTypeId)) {
      return {
        kind: 'UNEXPECTED_WASTE_TYPE',
        scheduledServiceId: service.id,
        wasteTypeId: entry.wasteTypeId,
      };
    }
  }
  const provided = new Set(
    entries.map((entry) =>
      entryKey(entry.scheduledServiceId, entry.wasteTypeId),
    ),
  );
  for (const service of services) {
    const discharged = dischargedWasteTypeIds(service);
    if (discharged.length === 0) {
      if (!entries.some((entry) => entry.scheduledServiceId === service.id)) {
        return { kind: 'MISSING_SERVICE', scheduledServiceId: service.id };
      }
      continue;
    }
    const missing = discharged.find(
      (wasteTypeId) => !provided.has(entryKey(service.id, wasteTypeId)),
    );
    if (missing) {
      return {
        kind: 'MISSING_WASTE_TYPE',
        scheduledServiceId: service.id,
        wasteTypeId: missing,
      };
    }
  }
  return null;
}
