import type { DriverAppChecklistItem } from '@repo/shared';

export type DepartureChecklistValue = Record<string, boolean>;

export function emptyDepartureChecklist(items: readonly DriverAppChecklistItem[]): DepartureChecklistValue {
    return Object.fromEntries(items.map((item) => [item.key, false]));
}

export function fullDepartureChecklist(items: readonly DriverAppChecklistItem[]): DepartureChecklistValue {
    return Object.fromEntries(items.map((item) => [item.key, true]));
}

export const CHECKED_ROW_CLASS = 'border-green-300 bg-green-50 dark:border-green-900 dark:bg-green-950/60';
export const CHECKED_BOX_CLASS = 'data-checked:border-green-600 data-checked:bg-green-600 dark:data-checked:bg-green-600';

export function isDepartureChecklistComplete(
    value: DepartureChecklistValue,
    items: readonly DriverAppChecklistItem[],
) {
    return items.length > 0 && items.every((item) => value[item.key] === true);
}
