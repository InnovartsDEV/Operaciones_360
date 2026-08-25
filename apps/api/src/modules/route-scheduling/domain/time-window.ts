export type TimeWindow = {
  pickupTime: string; // "HH:mm"
  durationMinutes: number;
};

function toMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

/** True when two "start time + duration" windows overlap at all. */
export function timeWindowsOverlap(a: TimeWindow, b: TimeWindow): boolean {
  const aStart = toMinutes(a.pickupTime);
  const aEnd = aStart + a.durationMinutes;
  const bStart = toMinutes(b.pickupTime);
  const bEnd = bStart + b.durationMinutes;
  return aStart < bEnd && bStart < aEnd;
}

/** "HH:mm" + minutes → "HH:mm", wrapping within a single day. */
export function addMinutesToTime(hhmm: string, minutes: number): string {
  const total = (toMinutes(hhmm) + minutes) % (24 * 60);
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}
