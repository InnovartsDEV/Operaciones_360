import {
  bogotaDayStart,
  bogotaNextDayStart,
  bogotaTodayDate,
} from './bogota-date';

describe('bogota-date helpers', () => {
  it('bogotaTodayDate returns UTC midnight of the Bogota calendar day', () => {
    expect(
      bogotaTodayDate(new Date('2026-10-21T04:00:00.000Z')).toISOString(),
    ).toBe('2026-10-20T00:00:00.000Z');
    expect(
      bogotaTodayDate(new Date('2026-10-21T05:00:00.000Z')).toISOString(),
    ).toBe('2026-10-21T00:00:00.000Z');
  });

  it('bogotaDayStart maps a date to Bogota midnight', () => {
    expect(bogotaDayStart('2026-10-20').toISOString()).toBe(
      '2026-10-20T05:00:00.000Z',
    );
  });

  it('bogotaNextDayStart maps a date to the next Bogota midnight', () => {
    expect(bogotaNextDayStart('2026-10-20').toISOString()).toBe(
      '2026-10-21T05:00:00.000Z',
    );
  });
});
