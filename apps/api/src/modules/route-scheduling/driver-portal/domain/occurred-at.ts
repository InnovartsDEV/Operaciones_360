import { DRIVER_OCCURRED_AT_INVALID_MESSAGE } from '@repo/shared';

export const OCCURRED_AT_FUTURE_TOLERANCE_MS = 5 * 60_000;
export const OCCURRED_AT_MAX_AGE_MS = 48 * 60 * 60_000;
export const OCCURRED_AT_TOO_OLD_MESSAGE =
  'La acción se registró hace más de 48 horas y ya no se puede sincronizar.';

export type OccurredAtResult = { at: Date } | { error: string };

export function resolveOccurredAt(value: unknown, now: Date): OccurredAtResult {
  if (value === undefined || value === null || value === '') return { at: now };
  if (typeof value !== 'string') {
    return { error: DRIVER_OCCURRED_AT_INVALID_MESSAGE };
  }
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) {
    return { error: DRIVER_OCCURRED_AT_INVALID_MESSAGE };
  }
  const diff = at.getTime() - now.getTime();
  if (diff > OCCURRED_AT_FUTURE_TOLERANCE_MS) {
    return { error: DRIVER_OCCURRED_AT_INVALID_MESSAGE };
  }
  if (diff > 0) return { at: now };
  if (-diff > OCCURRED_AT_MAX_AGE_MS)
    return { error: OCCURRED_AT_TOO_OLD_MESSAGE };
  return { at };
}
