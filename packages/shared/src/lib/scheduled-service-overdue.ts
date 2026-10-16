import type { ScheduledServiceStatus } from '../entities/fixed-route';

const BOGOTA_UTC_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const NOT_PENDING_STATUSES: readonly ScheduledServiceStatus[] = ['PENDIENTE_INGRESO', 'EJECUTADO', 'CANCELADO'];

export type OverdueCandidate = {
    status: ScheduledServiceStatus;
    serviceDate: string;
};

export function scheduledServiceDeadline(service: Omit<OverdueCandidate, 'status'>): Date | null {
    const dayStart = Date.parse(`${service.serviceDate.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(dayStart)) return null;
    return new Date(dayStart + BOGOTA_UTC_OFFSET_MS + DAY_MS);
}

export function isScheduledServiceOverdue(service: OverdueCandidate, now: Date): boolean {
    if (NOT_PENDING_STATUSES.includes(service.status)) return false;
    const deadline = scheduledServiceDeadline(service);
    return deadline !== null && now.getTime() > deadline.getTime();
}
