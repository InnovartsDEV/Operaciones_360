import { DEPARTURE_CHECKLIST_KEYS } from '@repo/shared';

export type DepartureChecklistKey = (typeof DEPARTURE_CHECKLIST_KEYS)[number];
export type DepartureChecklistValue = Record<DepartureChecklistKey, boolean>;

export const EMPTY_DEPARTURE_CHECKLIST = Object.fromEntries(
    DEPARTURE_CHECKLIST_KEYS.map((key) => [key, false]),
) as DepartureChecklistValue;

export const FULL_DEPARTURE_CHECKLIST = Object.fromEntries(
    DEPARTURE_CHECKLIST_KEYS.map((key) => [key, true]),
) as DepartureChecklistValue;

export const CHECKED_ROW_CLASS = 'border-green-300 bg-green-50 dark:border-green-900 dark:bg-green-950/60';
export const CHECKED_BOX_CLASS = 'data-checked:border-green-600 data-checked:bg-green-600 dark:data-checked:bg-green-600';

export function isDepartureChecklistComplete(value: DepartureChecklistValue) {
    return DEPARTURE_CHECKLIST_KEYS.every((key) => value[key]);
}
