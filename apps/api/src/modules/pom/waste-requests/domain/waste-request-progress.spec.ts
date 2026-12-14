import {
  closeThresholdKg,
  computeProgress,
  decideProgressActions,
  progressFromTotals,
  requestedKgOf,
  totalRequestedKg,
  type ProgressDecisionInput,
  type ProgressEntryInput,
  type ProgressItemInput,
} from './waste-request-progress';

const RESPEL = 'wt-respel';
const APROVECHABLE = 'wt-aprovechable';
const OTHER = 'wt-otro';

const items: ProgressItemInput[] = [
  {
    itemId: 'i-1',
    wasteTypeId: RESPEL,
    wasteTypeName: 'RESPEL',
    requestedKg: 6000,
  },
  {
    itemId: 'i-2',
    wasteTypeId: APROVECHABLE,
    wasteTypeName: 'Aprovechable',
    requestedKg: 4000,
  },
];

function entry(overrides: Partial<ProgressEntryInput>): ProgressEntryInput {
  return {
    wasteTypeId: RESPEL,
    allocatedKg: 0,
    tripId: 'trip-1',
    ticketNumber: 1,
    plate: 'ABC123',
    serviceDate: '2026-10-27',
    ...overrides,
  };
}

function decision(
  overrides: Partial<ProgressDecisionInput> = {},
): ProgressDecisionInput {
  return {
    category: 'SCHEDULED',
    offersStartExecution: true,
    pendienteDeProgramacion: false,
    progress: { requestedKg: 10000, overageKg: 0, closeSuggested: false },
    hasFinalizedTrip: true,
    activeServices: 2,
    pendingServices: 1,
    notified: { closeSuggested: false, overage: false, shortfall: false },
    ...overrides,
  };
}

describe('computeProgress', () => {
  it('sums delivered kg per item, trip and total', () => {
    const progress = computeProgress(
      items,
      [
        entry({
          wasteTypeId: RESPEL,
          allocatedKg: 4000.5,
          tripId: 't-1',
          ticketNumber: 10,
        }),
        entry({
          wasteTypeId: APROVECHABLE,
          allocatedKg: 2799.5,
          tripId: 't-1',
          ticketNumber: 10,
        }),
        entry({
          wasteTypeId: RESPEL,
          allocatedKg: 1000,
          tripId: 't-2',
          ticketNumber: 11,
        }),
      ],
      5,
    );
    expect(progress.requestedKg).toBe(10000);
    expect(progress.deliveredKg).toBe(7800);
    expect(progress.shortfallKg).toBe(2200);
    expect(progress.overageKg).toBe(0);
    expect(progress.percent).toBe(78);
    expect(progress.closeSuggested).toBe(false);
    expect(progress.items.map((item) => item.deliveredKg)).toEqual([
      5000.5, 2799.5,
    ]);
    expect(progress.trips).toEqual([
      expect.objectContaining({
        tripId: 't-1',
        ticketNumber: 10,
        allocatedKg: 6800,
      }),
      expect.objectContaining({
        tripId: 't-2',
        ticketNumber: 11,
        allocatedKg: 1000,
      }),
    ]);
  });

  it('puts waste types outside the request in otherKg but counts them in the total', () => {
    const progress = computeProgress(
      items,
      [
        entry({ wasteTypeId: RESPEL, allocatedKg: 500 }),
        entry({ wasteTypeId: OTHER, allocatedKg: 120.25 }),
      ],
      5,
    );
    expect(progress.otherKg).toBe(120.25);
    expect(progress.deliveredKg).toBe(620.25);
  });

  it('suggests closing within the tolerance', () => {
    const progress = computeProgress(items, [entry({ allocatedKg: 9800 })], 5);
    expect(progress.percent).toBe(98);
    expect(progress.closeSuggested).toBe(true);
  });

  it('with 0 % tolerance only suggests closing at 100 %', () => {
    expect(
      computeProgress(items, [entry({ allocatedKg: 9990 })], 0).closeSuggested,
    ).toBe(false);
    expect(
      computeProgress(items, [entry({ allocatedKg: 10000 })], 0).closeSuggested,
    ).toBe(true);
  });

  it('reports overage above the requested kg', () => {
    const progress = computeProgress(items, [entry({ allocatedKg: 11000 })], 5);
    expect(progress.overageKg).toBe(1000);
    expect(progress.shortfallKg).toBe(0);
    expect(progress.percent).toBe(100);
    expect(progress.closeSuggested).toBe(true);
  });

  it('leaves requested, percent and suggestion empty when an item has no kg', () => {
    const progress = computeProgress(
      [
        ...items,
        {
          itemId: 'i-3',
          wasteTypeId: OTHER,
          wasteTypeName: 'Bolsas',
          requestedKg: null,
        },
      ],
      [entry({ allocatedKg: 3000 })],
      5,
    );
    expect(progress.requestedKg).toBeNull();
    expect(progress.percent).toBeNull();
    expect(progress.shortfallKg).toBeNull();
    expect(progress.overageKg).toBeNull();
    expect(progress.closeSuggested).toBe(false);
    expect(progress.deliveredKg).toBe(3000);
    expect(progress.items[0].deliveredKg).toBe(3000);
  });

  it('starts empty without weighings', () => {
    const progress = computeProgress(items, [], 5);
    expect(progress.deliveredKg).toBe(0);
    expect(progress.percent).toBe(0);
    expect(progress.trips).toEqual([]);
  });

  it('computes the close threshold', () => {
    expect(closeThresholdKg(10000, 5)).toBe(9500);
    expect(closeThresholdKg(10000, 0)).toBe(10000);
  });
});

describe('decideProgressActions', () => {
  it('moves PROGRAMADA to EN_EJECUCION after the first finalized trip', () => {
    expect(decideProgressActions(decision()).startExecution).toBe(true);
  });

  it('keeps PROGRAMADA while no trip is finalized', () => {
    expect(
      decideProgressActions(decision({ hasFinalizedTrip: false }))
        .startExecution,
    ).toBe(false);
  });

  it('does not change status when already EN_EJECUCION', () => {
    expect(
      decideProgressActions(
        decision({ category: 'IN_PROGRESS', offersStartExecution: false }),
      ).startExecution,
    ).toBe(false);
  });

  it('never closes the request', () => {
    const result = decideProgressActions(
      decision({
        category: 'IN_PROGRESS',
        offersStartExecution: false,
        pendingServices: 0,
        progress: { requestedKg: 10000, overageKg: 0, closeSuggested: true },
      }),
    );
    expect(result.startExecution).toBe(false);
    expect(result.pendienteDeProgramacion).toBe(false);
    expect(result.notify).toEqual(['CLOSE_SUGGESTED']);
  });

  it('notifies close suggestion and overage only once', () => {
    const progress = {
      requestedKg: 10000,
      overageKg: 1000,
      closeSuggested: true,
    };
    expect(decideProgressActions(decision({ progress })).notify).toEqual([
      'CLOSE_SUGGESTED',
      'OVERAGE',
    ]);
    expect(
      decideProgressActions(
        decision({
          progress,
          notified: { closeSuggested: true, overage: true, shortfall: false },
        }),
      ).notify,
    ).toEqual([]);
  });

  it('flags shortfall when every vehicle was weighed below the threshold', () => {
    const result = decideProgressActions(
      decision({
        category: 'IN_PROGRESS',
        offersStartExecution: false,
        pendingServices: 0,
      }),
    );
    expect(result.pendienteDeProgramacion).toBe(true);
    expect(result.notify).toEqual(['SHORTFALL']);
  });

  it('keeps shortfall pending without notifying twice', () => {
    const result = decideProgressActions(
      decision({
        category: 'IN_PROGRESS',
        offersStartExecution: false,
        pendingServices: 0,
        notified: { closeSuggested: false, overage: false, shortfall: true },
      }),
    );
    expect(result.pendienteDeProgramacion).toBe(true);
    expect(result.notify).toEqual([]);
  });

  it('does not flag shortfall while vehicles are still pending', () => {
    const result = decideProgressActions(
      decision({
        category: 'IN_PROGRESS',
        offersStartExecution: false,
        pendingServices: 1,
      }),
    );
    expect(result.pendienteDeProgramacion).toBe(false);
    expect(result.notify).toEqual([]);
  });

  it('is pending without notice when there are no active vehicles', () => {
    const result = decideProgressActions(
      decision({
        activeServices: 0,
        pendingServices: 0,
        hasFinalizedTrip: false,
      }),
    );
    expect(result.pendienteDeProgramacion).toBe(true);
    expect(result.notify).toEqual([]);
  });

  it('notifies ALL_WEIGHED when requested kg is unknown', () => {
    const result = decideProgressActions(
      decision({
        category: 'IN_PROGRESS',
        offersStartExecution: false,
        pendingServices: 0,
        progress: { requestedKg: null, overageKg: null, closeSuggested: false },
      }),
    );
    expect(result.pendienteDeProgramacion).toBe(false);
    expect(result.notify).toEqual(['ALL_WEIGHED']);
  });

  it('does nothing for requests that are not in progress', () => {
    const result = decideProgressActions(
      decision({
        category: 'COMPLETED',
        offersStartExecution: false,
        pendienteDeProgramacion: false,
        pendingServices: 0,
        progress: { requestedKg: 10000, overageKg: 500, closeSuggested: true },
      }),
    );
    expect(result).toEqual({
      startExecution: false,
      pendienteDeProgramacion: false,
      notify: [],
    });
  });
});

describe('requested kg', () => {
  it('converts an item quantity with the unit factor to kg', () => {
    expect(requestedKgOf(2.5, 1000)).toBe(2500);
    expect(requestedKgOf(10, 0.45359237)).toBe(4.54);
    expect(requestedKgOf(20, null)).toBeNull();
  });

  it('sums the items only when every item converts', () => {
    expect(
      totalRequestedKg([{ requestedKg: 6000 }, { requestedKg: 4000.5 }]),
    ).toBe(10000.5);
    expect(
      totalRequestedKg([{ requestedKg: 6000 }, { requestedKg: null }]),
    ).toBeNull();
    expect(totalRequestedKg([])).toBeNull();
  });
});

describe('progressFromTotals', () => {
  it('rebuilds the list progress from the stored kg', () => {
    const progress = progressFromTotals({
      items: [
        { ...items[0], deliveredKg: 5000 },
        { ...items[1], deliveredKg: 4000 },
      ],
      deliveredKg: 9600,
      tolerancePercent: 5,
    });

    expect(progress).toMatchObject({
      requestedKg: 10000,
      deliveredKg: 9600,
      shortfallKg: 400,
      overageKg: 0,
      percent: 96,
      closeSuggested: true,
      otherKg: 600,
      trips: [],
    });
    expect(progress.items.map((item) => item.deliveredKg)).toEqual([
      5000, 4000,
    ]);
  });
});
