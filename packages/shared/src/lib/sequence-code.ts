import type { SequenceFormat, SequenceKey } from '../entities/organization-settings';
import { getBogotaDateParts } from './bogota-date';

type SequenceCodeFormat = Pick<SequenceFormat, 'prefix' | 'digits' | 'includeYear' | 'resetYearly'>;

export function formatSequenceCode(
    format: SequenceCodeFormat,
    value: number,
    date: Date = new Date(),
): string {
    const parts: string[] = [];
    const prefix = format.prefix.trim();
    if (prefix) parts.push(prefix);
    if (format.includeYear) parts.push(String(getBogotaDateParts(date).year));
    const integer = Number.isFinite(value) ? Math.trunc(value) : 0;
    parts.push(String(integer).padStart(format.digits, '0'));
    return parts.join('-');
}

export type SequenceCounterValues = {
    last: number;
    lastThisYear: number;
};

export type SequenceCounters = Record<SequenceKey, SequenceCounterValues>;

export function nextSequenceValue(
    format: Pick<SequenceFormat, 'resetYearly' | 'startAt'>,
    counter: SequenceCounterValues | undefined,
): number {
    const last = format.resetYearly ? (counter?.lastThisYear ?? 0) : (counter?.last ?? 0);
    return Math.max(last + 1, format.startAt);
}

export function sequenceScopeKey(format: Pick<SequenceFormat, 'resetYearly'>, date: Date = new Date()): string {
    return format.resetYearly ? String(getBogotaDateParts(date).year) : '';
}
