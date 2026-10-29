import { bogotaTodayDate } from '../../../../common/date/bogota-date';
import { isClientTariffInRange, isTariffExpired } from './tariff-validity';

const oct20 = new Date('2026-10-20T00:00:00.000Z');

function todayAt(instant: string): Date {
  return bogotaTodayDate(new Date(instant));
}

describe('tariff validity in Bogota time', () => {
  it.each([
    ['Oct 19 18:59 Bogota', '2026-10-19T23:59:00.000Z', false],
    ['Oct 19 19:01 Bogota', '2026-10-20T00:01:00.000Z', false],
    ['Oct 20 23:00 Bogota', '2026-10-21T04:00:00.000Z', false],
    ['Oct 21 00:01 Bogota', '2026-10-21T05:01:00.000Z', true],
  ])('expiry Oct 20 at %s expired=%s', (_label, instant, expected) => {
    expect(isTariffExpired(oct20, todayAt(instant))).toBe(expected);
  });

  it('never expires without expiry date', () => {
    expect(isTariffExpired(null, bogotaTodayDate())).toBe(false);
  });

  it('validFrom Oct 20 is not valid on Oct 19 at 20:00 Bogota', () => {
    const today = todayAt('2026-10-20T01:00:00.000Z');
    expect(
      isClientTariffInRange({ validFrom: oct20, validUntil: null }, today),
    ).toBe(false);
  });

  it('validFrom Oct 20 is valid on Oct 20 at 00:01 Bogota', () => {
    const today = todayAt('2026-10-20T05:01:00.000Z');
    expect(
      isClientTariffInRange({ validFrom: oct20, validUntil: null }, today),
    ).toBe(true);
  });

  it('validUntil Oct 20 is still valid on Oct 20 at 22:00 Bogota', () => {
    const today = todayAt('2026-10-21T03:00:00.000Z');
    expect(
      isClientTariffInRange({ validFrom: null, validUntil: oct20 }, today),
    ).toBe(true);
  });

  it('validUntil Oct 20 is over on Oct 21 Bogota', () => {
    const today = todayAt('2026-10-21T05:01:00.000Z');
    expect(
      isClientTariffInRange({ validFrom: null, validUntil: oct20 }, today),
    ).toBe(false);
  });
});
