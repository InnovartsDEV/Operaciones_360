import { isDateCovered, rangeHasCoverageGap } from './contract-coverage';

const windows = [
  { start: '2026-01-01', end: '2026-06-30' },
  { start: '2026-07-01', end: '2026-12-31' },
  { start: '2027-03-01', end: '2027-03-31' },
];

describe('isDateCovered', () => {
  it('has no restriction when the client has no contracts', () => {
    expect(isDateCovered(undefined, '2030-01-01')).toBe(true);
    expect(isDateCovered([], '2030-01-01')).toBe(true);
  });

  it('accepts dates inside any contract, including its limits', () => {
    expect(isDateCovered(windows, '2026-01-01')).toBe(true);
    expect(isDateCovered(windows, '2026-12-31')).toBe(true);
    expect(isDateCovered(windows, '2027-03-15')).toBe(true);
  });

  it('rejects dates outside every contract', () => {
    expect(isDateCovered(windows, '2025-12-31')).toBe(false);
    expect(isDateCovered(windows, '2027-02-01')).toBe(false);
  });
});

describe('rangeHasCoverageGap', () => {
  it('has no gap without contracts', () => {
    expect(rangeHasCoverageGap(undefined, '2026-01-01', null)).toBe(false);
  });

  it('joins consecutive contracts', () => {
    expect(rangeHasCoverageGap(windows, '2026-02-01', '2026-11-30')).toBe(
      false,
    );
  });

  it('detects a start before the first contract', () => {
    expect(rangeHasCoverageGap(windows, '2025-12-01', '2026-03-01')).toBe(true);
  });

  it('detects a hole between contracts', () => {
    expect(rangeHasCoverageGap(windows, '2026-11-01', '2027-03-10')).toBe(true);
  });

  it('treats an open-ended route as uncovered after the last contract', () => {
    expect(rangeHasCoverageGap(windows, '2027-03-05', null)).toBe(true);
  });
});
