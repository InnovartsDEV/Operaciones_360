import { addMinutesToTime, timeWindowsOverlap } from './time-window';

describe('timeWindowsOverlap', () => {
  it('detects overlap when windows intersect', () => {
    const a = { pickupTime: '09:00', durationMinutes: 60 };
    const b = { pickupTime: '09:30', durationMinutes: 30 };
    expect(timeWindowsOverlap(a, b)).toBe(true);
  });

  it('detects no overlap when one window ends exactly when the other starts', () => {
    const a = { pickupTime: '09:00', durationMinutes: 60 };
    const b = { pickupTime: '10:00', durationMinutes: 30 };
    expect(timeWindowsOverlap(a, b)).toBe(false);
  });

  it('detects no overlap for windows far apart', () => {
    const a = { pickupTime: '09:00', durationMinutes: 30 };
    const b = { pickupTime: '14:00', durationMinutes: 30 };
    expect(timeWindowsOverlap(a, b)).toBe(false);
  });

  it('detects overlap when one window fully contains the other', () => {
    const a = { pickupTime: '08:00', durationMinutes: 240 };
    const b = { pickupTime: '09:00', durationMinutes: 15 };
    expect(timeWindowsOverlap(a, b)).toBe(true);
  });

  it('is symmetric', () => {
    const a = { pickupTime: '09:00', durationMinutes: 60 };
    const b = { pickupTime: '09:30', durationMinutes: 30 };
    expect(timeWindowsOverlap(a, b)).toBe(timeWindowsOverlap(b, a));
  });
});

describe('addMinutesToTime', () => {
  it('adds minutes within the same hour', () => {
    expect(addMinutesToTime('09:00', 15)).toBe('09:15');
  });

  it('rolls over to the next hour', () => {
    expect(addMinutesToTime('09:45', 30)).toBe('10:15');
  });

  it('wraps past midnight', () => {
    expect(addMinutesToTime('23:30', 60)).toBe('00:30');
  });
});
