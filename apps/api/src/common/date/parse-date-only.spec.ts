import { BadRequestException } from '@nestjs/common';
import { parseDateOnly } from './parse-date-only';

describe('parseDateOnly', () => {
  it('rejects a day that does not exist in the month', () => {
    expect(() => parseDateOnly('2026-11-31')).toThrow(BadRequestException);
    expect(() => parseDateOnly('2026-11-31')).toThrow('La fecha no es válida.');
  });

  it('rejects February 29 on a non leap year', () => {
    expect(() => parseDateOnly('2026-02-29')).toThrow(BadRequestException);
  });

  it('accepts February 29 on a leap year', () => {
    expect(parseDateOnly('2028-02-29').toISOString()).toBe(
      '2028-02-29T00:00:00.000Z',
    );
  });

  it('keeps only the date part of a full ISO timestamp', () => {
    expect(parseDateOnly('2026-10-19T05:00:00.000Z').toISOString()).toBe(
      '2026-10-19T00:00:00.000Z',
    );
  });

  it('rejects text that is not a date', () => {
    expect(() => parseDateOnly('abc')).toThrow(BadRequestException);
    expect(() => parseDateOnly('')).toThrow(BadRequestException);
  });
});
