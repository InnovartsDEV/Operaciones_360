import type { ScheduledServiceStatus } from '../entities/fixed-route';

const BOGOTA_UTC_OFFSET_MS = 5 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const NOT_PENDING_STATUSES: readonly ScheduledServiceStatus[] = ['PENDIENTE_INGRESO', 'EJECUTADO', 'CANCELADO'];

export type OverdueCandidate = {
    status: ScheduledServiceStatus;
    serviceDate: string;
    pickupTime: string | null;
    durationMinutes?: number | null;
};

function pickupMinutes(pickupTime: string | null): number | null {
    if (!pickupTime) return null;
    const match = /^(\d{1,2}):(\d{2})$/.exec(pickupTime);
    if (!match) return null;
    return Number(match[1]) * 60 + Number(match[2]);
}

export function scheduledServiceDeadline(service: Omit<OverdueCandidate, 'status'>): Date | null {
    const dayStart = Date.parse(`${service.serviceDate.slice(0, 10)}T00:00:00Z`);
    if (Number.isNaN(dayStart)) return null;
    const localMidnight = dayStart + BOGOTA_UTC_OFFSET_MS;
    const minutes = pickupMinutes(service.pickupTime);
    if (minutes === null) return new Date(localMidnight + DAY_MS);
    return new Date(localMidnight + (minutes + (service.durationMinutes ?? 0)) * MINUTE_MS);
}

export function isScheduledServiceOverdue(service: OverdueCandidate, now: Date): boolean {
    if (NOT_PENDING_STATUSES.includes(service.status)) return false;
    const deadline = scheduledServiceDeadline(service);
    return deadline !== null && now.getTime() > deadline.getTime();
}
