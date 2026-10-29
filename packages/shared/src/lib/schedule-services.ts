import type {
    ScheduledServicePriority,
    ScheduledServiceSource,
    ScheduledServiceStatus,
} from '../entities/fixed-route';
import type { ScheduleServiceRow } from '../entities/schedule-services';
import { isScheduledServiceOverdue } from './scheduled-service-overdue';

export type ScheduleFilters = {
    from?: string;
    to?: string;
    vehicleId?: string;
    driverId?: string;
    status?: readonly ScheduledServiceStatus[];
    priority?: readonly ScheduledServicePriority[];
    source?: ScheduledServiceSource;
    search?: string;
    overdue?: boolean;
};

export type ScheduleRowLike = Pick<
    ScheduleServiceRow,
    | 'id'
    | 'vehicleId'
    | 'driverId'
    | 'status'
    | 'priority'
    | 'sourceType'
    | 'serviceDate'
    | 'pickupTime'
    | 'createdAt'
    | 'label'
    | 'serviceNumber'
    | 'vehiclePlate'
    | 'driverDisplayName'
>;

export function normalizeScheduleSearch(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[\s-]+/g, ' ')
        .trim()
        .toLowerCase();
}

export function scheduleRowDate(row: Pick<ScheduleRowLike, 'serviceDate'>): string {
    return row.serviceDate.slice(0, 10);
}

function matchesText(row: ScheduleRowLike, query: string): boolean {
    const needle = normalizeScheduleSearch(query);
    if (!needle) return true;
    const compactNeedle = needle.replace(/ /g, '');
    return [row.label, row.serviceNumber, row.vehiclePlate, row.driverDisplayName].some((value) => {
        if (!value) return false;
        const text = normalizeScheduleSearch(value);
        return text.includes(needle) || text.replace(/ /g, '').includes(compactNeedle);
    });
}

export function matchesScheduleFilters(row: ScheduleRowLike, filters: ScheduleFilters, now: Date = new Date()): boolean {
    const rowDate = scheduleRowDate(row);
    if (filters.from && rowDate < filters.from) return false;
    if (filters.to && rowDate > filters.to) return false;
    if (filters.vehicleId && row.vehicleId !== filters.vehicleId) return false;
    if (filters.driverId && row.driverId !== filters.driverId) return false;
    if (filters.status?.length && !filters.status.includes(row.status)) return false;
    if (filters.priority?.length && !filters.priority.includes(row.priority)) return false;
    if (filters.source && row.sourceType !== filters.source) return false;
    if (filters.search && !matchesText(row, filters.search)) return false;
    if (filters.overdue && !isScheduledServiceOverdue(row, now)) return false;
    return true;
}

function compareText(a: string | null, b: string | null, nullsFirst: boolean): number {
    if (a === b) return 0;
    if (a === null) return nullsFirst ? -1 : 1;
    if (b === null) return nullsFirst ? 1 : -1;
    return a < b ? -1 : 1;
}

export function compareScheduleRows(a: ScheduleRowLike, b: ScheduleRowLike): number {
    return (
        compareText(a.vehiclePlate?.toUpperCase() ?? null, b.vehiclePlate?.toUpperCase() ?? null, false) ||
        compareText(scheduleRowDate(a), scheduleRowDate(b), false) ||
        compareText(a.pickupTime, b.pickupTime, true) ||
        compareText(a.createdAt, b.createdAt, false) ||
        compareText(a.id, b.id, false)
    );
}

export function filterAndSortScheduleRows<T extends ScheduleRowLike>(rows: readonly T[], filters: ScheduleFilters): T[] {
    return rows.filter((row) => matchesScheduleFilters(row, filters)).sort(compareScheduleRows);
}

export function paginateScheduleRows<T>(rows: readonly T[], limit: number, offset: number): { items: T[]; total: number } {
    return { items: rows.slice(offset, offset + limit), total: rows.length };
}
