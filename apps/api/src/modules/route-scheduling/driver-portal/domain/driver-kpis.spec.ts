import {
  bogotaToday,
  computeDriverDailyKpis,
  haversineKm,
  isCompletedOnTime,
  type KpiService,
} from './driver-kpis';

const DATE = '2026-09-24';

function makeService(overrides: Partial<KpiService> = {}): KpiService {
  return {
    id: 'ss-1',
    status: 'PROGRAMADO',
    serviceDate: new Date(`${DATE}T00:00:00.000Z`),
    pickupTime: null,
    durationMinutes: null,
    completedAt: null,
    ...overrides,
  };
}

describe('computeDriverDailyKpis', () => {
  it('returns zeros when there are no services', () => {
    expect(computeDriverDailyKpis(DATE, [], new Map())).toEqual({
      date: DATE,
      assigned: 0,
      completed: 0,
      onTime: 0,
      compliancePct: 0,
      kmTraveled: 0,
    });
  });

  it('excludes cancelled services from assigned', () => {
    const kpis = computeDriverDailyKpis(
      DATE,
      [makeService({ id: 'a' }), makeService({ id: 'b', status: 'CANCELADO' })],
      new Map(),
    );
    expect(kpis.assigned).toBe(1);
  });

  it('computes compliance as on-time completed over assigned', () => {
    const kpis = computeDriverDailyKpis(
      DATE,
      [
        makeService({
          id: 'on-time',
          status: 'EJECUTADO',
          pickupTime: '08:00',
          durationMinutes: 30,
          completedAt: new Date(`${DATE}T13:20:00.000Z`),
        }),
        makeService({
          id: 'late',
          status: 'EJECUTADO',
          pickupTime: '08:00',
          durationMinutes: 30,
          completedAt: new Date(`${DATE}T13:45:00.000Z`),
        }),
        makeService({ id: 'pending' }),
        makeService({ id: 'pending-2' }),
      ],
      new Map(),
    );
    expect(kpis).toMatchObject({
      assigned: 4,
      completed: 2,
      onTime: 1,
      compliancePct: 25,
    });
  });

  it('counts executed services without completedAt as completed but not on time', () => {
    const kpis = computeDriverDailyKpis(
      DATE,
      [makeService({ status: 'EJECUTADO', completedAt: null })],
      new Map(),
    );
    expect(kpis.completed).toBe(1);
    expect(kpis.onTime).toBe(0);
  });

  it('counts services pending scale entry as completed and on time', () => {
    const kpis = computeDriverDailyKpis(
      DATE,
      [
        makeService({
          id: 'pending-entry',
          status: 'PENDIENTE_INGRESO',
          pickupTime: '08:00',
          durationMinutes: 30,
          completedAt: new Date(`${DATE}T13:20:00.000Z`),
        }),
        makeService({
          id: 'executed',
          status: 'EJECUTADO',
          pickupTime: '08:00',
          durationMinutes: 30,
          completedAt: new Date(`${DATE}T13:25:00.000Z`),
        }),
        makeService({ id: 'collecting', status: 'RECOLECTANDO' }),
      ],
      new Map(),
    );
    expect(kpis).toMatchObject({
      assigned: 3,
      completed: 2,
      onTime: 2,
      compliancePct: 67,
    });
  });

  it('includes stops pending scale entry in the traveled distance', () => {
    const locations = new Map([
      ['a', { lat: 4.6, lng: -74.08 }],
      ['b', { lat: 4.7, lng: -74.08 }],
    ]);
    const kpis = computeDriverDailyKpis(
      DATE,
      [
        makeService({
          id: 'a',
          status: 'EJECUTADO',
          completedAt: new Date(`${DATE}T14:00:00.000Z`),
        }),
        makeService({
          id: 'b',
          status: 'PENDIENTE_INGRESO',
          completedAt: new Date(`${DATE}T15:00:00.000Z`),
        }),
      ],
      locations,
    );
    expect(kpis.kmTraveled).toBeCloseTo(11.1, 1);
  });

  it('sums distance between completed stops in completion order', () => {
    const locations = new Map([
      ['a', { lat: 4.6, lng: -74.08 }],
      ['b', { lat: 4.7, lng: -74.08 }],
      ['c', { lat: 4.8, lng: -74.08 }],
    ]);
    const kpis = computeDriverDailyKpis(
      DATE,
      [
        makeService({
          id: 'c',
          status: 'EJECUTADO',
          completedAt: new Date(`${DATE}T16:00:00.000Z`),
        }),
        makeService({
          id: 'a',
          status: 'EJECUTADO',
          completedAt: new Date(`${DATE}T14:00:00.000Z`),
        }),
        makeService({
          id: 'b',
          status: 'EJECUTADO',
          completedAt: new Date(`${DATE}T15:00:00.000Z`),
        }),
      ],
      locations,
    );
    expect(kpis.kmTraveled).toBeCloseTo(22.2, 1);
  });
});

describe('isCompletedOnTime', () => {
  it('uses the end of the Bogota day when there is no pickup time', () => {
    const service = makeService({
      status: 'EJECUTADO',
      completedAt: new Date('2026-09-25T04:59:00.000Z'),
    });
    expect(isCompletedOnTime(service)).toBe(true);
    expect(
      isCompletedOnTime({
        ...service,
        completedAt: new Date('2026-09-25T05:01:00.000Z'),
      }),
    ).toBe(false);
  });

  it('treats a service pending scale entry as completed', () => {
    expect(
      isCompletedOnTime(
        makeService({
          status: 'PENDIENTE_INGRESO',
          completedAt: new Date('2026-09-24T20:00:00.000Z'),
        }),
      ),
    ).toBe(true);
  });

  it('never counts a service still being collected', () => {
    expect(
      isCompletedOnTime(
        makeService({
          status: 'RECOLECTANDO',
          completedAt: new Date('2026-09-24T20:00:00.000Z'),
        }),
      ),
    ).toBe(false);
  });
});

describe('haversineKm', () => {
  it('returns zero for the same point', () => {
    expect(haversineKm({ lat: 4.6, lng: -74 }, { lat: 4.6, lng: -74 })).toBe(0);
  });
});

describe('bogotaToday', () => {
  it('uses the Bogota calendar day', () => {
    expect(
      bogotaToday(new Date('2026-09-25T03:00:00.000Z')).toISOString(),
    ).toBe('2026-09-24T00:00:00.000Z');
  });
});
