import {
  isWasteRequestInProgress,
  type WasteRequestProgress,
  type WasteRequestProgressNotice,
  type WasteRequestStatus,
} from '@repo/shared';

export type ProgressItemInput = {
  itemId: string;
  wasteTypeId: string;
  wasteTypeName: string | null;
  requestedKg: number | null;
};

export type ProgressEntryInput = {
  wasteTypeId: string;
  allocatedKg: number;
  tripId: string;
  ticketNumber: number | null;
  plate: string;
  serviceDate: string;
};

export type ComputedProgress = Omit<WasteRequestProgress, 'updatedAt'>;

export type ProgressDecisionInput = {
  status: WasteRequestStatus;
  pendienteDeProgramacion: boolean;
  progress: Pick<
    ComputedProgress,
    'requestedKg' | 'overageKg' | 'closeSuggested'
  >;
  hasFinalizedTrip: boolean;
  activeServices: number;
  pendingServices: number;
  activeWindows?: number;
  notified: {
    closeSuggested: boolean;
    overage: boolean;
    shortfall: boolean;
  };
};

export type ProgressDecision = {
  nextStatus: 'EN_EJECUCION' | null;
  pendienteDeProgramacion: boolean;
  notify: WasteRequestProgressNotice[];
};

function roundKg(value: number): number {
  return Math.round(value * 100) / 100;
}

export function requestedKgOf(
  quantity: number,
  factorToKg: number | null,
): number | null {
  if (factorToKg === null || !Number.isFinite(quantity)) return null;
  return roundKg(quantity * factorToKg);
}

export function totalRequestedKg(
  items: { requestedKg: number | null }[],
): number | null {
  if (items.length === 0) return null;
  if (items.some((item) => item.requestedKg === null)) return null;
  return roundKg(items.reduce((sum, item) => sum + (item.requestedKg ?? 0), 0));
}

export function closeThresholdKg(
  requestedKg: number,
  tolerancePercent: number,
): number {
  return roundKg(requestedKg * (1 - tolerancePercent / 100));
}

export function computeProgress(
  items: ProgressItemInput[],
  entries: ProgressEntryInput[],
  tolerancePercent: number,
): ComputedProgress {
  const itemByWasteType = new Map<string, ProgressItemInput>();
  for (const item of items) {
    if (!itemByWasteType.has(item.wasteTypeId)) {
      itemByWasteType.set(item.wasteTypeId, item);
    }
  }
  const deliveredByItem = new Map<string, number>();
  const trips = new Map<
    string,
    WasteRequestProgress['trips'][number] & { cents: number }
  >();
  let otherCents = 0;
  let deliveredCents = 0;
  for (const entry of entries) {
    const cents = Math.round(entry.allocatedKg * 100);
    deliveredCents += cents;
    const item = itemByWasteType.get(entry.wasteTypeId);
    if (item) {
      deliveredByItem.set(
        item.itemId,
        (deliveredByItem.get(item.itemId) ?? 0) + cents,
      );
    } else {
      otherCents += cents;
    }
    const trip = trips.get(entry.tripId) ?? {
      tripId: entry.tripId,
      ticketNumber: entry.ticketNumber,
      plate: entry.plate,
      serviceDate: entry.serviceDate,
      allocatedKg: 0,
      cents: 0,
    };
    trip.cents += cents;
    trips.set(entry.tripId, trip);
  }

  const requestedKg =
    items.length > 0 && items.every((item) => item.requestedKg !== null)
      ? roundKg(items.reduce((sum, item) => sum + (item.requestedKg ?? 0), 0))
      : null;
  const deliveredKg = deliveredCents / 100;
  const known = requestedKg !== null;

  return {
    requestedKg,
    deliveredKg,
    shortfallKg: known ? roundKg(Math.max(0, requestedKg - deliveredKg)) : null,
    overageKg: known ? roundKg(Math.max(0, deliveredKg - requestedKg)) : null,
    percent:
      known && requestedKg > 0
        ? Math.min(100, roundKg((deliveredKg / requestedKg) * 100))
        : null,
    tolerancePercent,
    closeSuggested:
      known &&
      requestedKg > 0 &&
      deliveredKg >= closeThresholdKg(requestedKg, tolerancePercent),
    items: items.map((item) => ({
      itemId: item.itemId,
      wasteTypeId: item.wasteTypeId,
      wasteTypeName: item.wasteTypeName,
      requestedKg: item.requestedKg,
      deliveredKg: (deliveredByItem.get(item.itemId) ?? 0) / 100,
    })),
    otherKg: otherCents / 100,
    trips: [...trips.values()]
      .map(({ cents, ...trip }) => ({ ...trip, allocatedKg: cents / 100 }))
      .sort(
        (a, b) =>
          a.serviceDate.localeCompare(b.serviceDate) ||
          (a.ticketNumber ?? Number.MAX_SAFE_INTEGER) -
            (b.ticketNumber ?? Number.MAX_SAFE_INTEGER),
      ),
  };
}

export function progressFromTotals(input: {
  items: (ProgressItemInput & { deliveredKg: number })[];
  deliveredKg: number;
  tolerancePercent: number;
}): ComputedProgress {
  const base = computeProgress(input.items, [], input.tolerancePercent);
  const { requestedKg } = base;
  const deliveredKg = roundKg(input.deliveredKg);
  const itemsKg = input.items.reduce((sum, item) => sum + item.deliveredKg, 0);
  const known = requestedKg !== null;
  return {
    ...base,
    deliveredKg,
    shortfallKg: known ? roundKg(Math.max(0, requestedKg - deliveredKg)) : null,
    overageKg: known ? roundKg(Math.max(0, deliveredKg - requestedKg)) : null,
    percent:
      known && requestedKg > 0
        ? Math.min(100, roundKg((deliveredKg / requestedKg) * 100))
        : null,
    closeSuggested:
      known &&
      requestedKg > 0 &&
      deliveredKg >= closeThresholdKg(requestedKg, input.tolerancePercent),
    items: input.items.map((item) => ({
      itemId: item.itemId,
      wasteTypeId: item.wasteTypeId,
      wasteTypeName: item.wasteTypeName,
      requestedKg: item.requestedKg,
      deliveredKg: item.deliveredKg,
    })),
    otherKg: roundKg(Math.max(0, deliveredKg - itemsKg)),
  };
}

export function decideProgressActions(
  input: ProgressDecisionInput,
): ProgressDecision {
  if (!isWasteRequestInProgress(input.status)) {
    return {
      nextStatus: null,
      pendienteDeProgramacion: input.pendienteDeProgramacion,
      notify: [],
    };
  }
  const notify: WasteRequestProgressNotice[] = [];
  const { progress, notified } = input;
  const known = progress.requestedKg !== null;
  const allWeighed = input.activeServices > 0 && input.pendingServices === 0;

  if (progress.closeSuggested && !notified.closeSuggested) {
    notify.push('CLOSE_SUGGESTED');
  }
  if ((progress.overageKg ?? 0) > 0 && !notified.overage) {
    notify.push('OVERAGE');
  }

  let pendienteDeProgramacion = false;
  if ((input.activeWindows ?? 0) > 0) {
    pendienteDeProgramacion = false;
  } else if (input.activeServices === 0) {
    pendienteDeProgramacion = true;
  } else if (allWeighed && known && !progress.closeSuggested) {
    pendienteDeProgramacion = true;
    if (!notified.shortfall) notify.push('SHORTFALL');
  } else if (allWeighed && !known && !notified.shortfall) {
    notify.push('ALL_WEIGHED');
  }

  return {
    nextStatus:
      input.status === 'PROGRAMADA' && input.hasFinalizedTrip
        ? 'EN_EJECUCION'
        : null,
    pendienteDeProgramacion,
    notify,
  };
}
