import {
  formatSequenceCode,
  nextSequenceValue,
  sequenceScopeKey,
} from '@repo/shared';

const format = {
  prefix: 'GD',
  digits: 5,
  includeYear: false,
  resetYearly: false,
  startAt: 1,
};

describe('formatSequenceCode', () => {
  it('pads without a prefix', () => {
    expect(formatSequenceCode({ ...format, prefix: '' }, 42)).toBe('00042');
  });

  it('uses a prefix and digits', () => {
    expect(
      formatSequenceCode({ ...format, prefix: 'SOL', digits: 5 }, 42),
    ).toBe('SOL-00042');
  });

  it('includes the Bogota year when configured', () => {
    const date = new Date('2027-01-01T04:59:59.000Z');
    expect(formatSequenceCode({ ...format, includeYear: true }, 42, date)).toBe(
      'GD-2026-00042',
    );
    expect(
      formatSequenceCode(
        { ...format, includeYear: true },
        42,
        new Date('2027-01-01T05:00:00.000Z'),
      ),
    ).toBe('GD-2027-00042');
  });

  it('supports one digit for the weighing ticket', () => {
    expect(formatSequenceCode({ ...format, prefix: '', digits: 1 }, 123)).toBe(
      '123',
    );
  });

  it('uses the year as scope key only when yearly reset is active', () => {
    const date = new Date('2026-06-15T12:00:00.000Z');
    expect(sequenceScopeKey({ resetYearly: true }, date)).toBe('2026');
    expect(sequenceScopeKey({ resetYearly: false }, date)).toBe('');
  });

  it('computes the next value from the counter and the start number', () => {
    const counter = { last: 89, lastThisYear: 4 };
    expect(nextSequenceValue({ resetYearly: false, startAt: 1 }, counter)).toBe(
      90,
    );
    expect(nextSequenceValue({ resetYearly: true, startAt: 1 }, counter)).toBe(
      5,
    );
    expect(
      nextSequenceValue({ resetYearly: false, startAt: 500 }, counter),
    ).toBe(500);
    expect(
      nextSequenceValue({ resetYearly: false, startAt: 1 }, undefined),
    ).toBe(1);
  });
});
