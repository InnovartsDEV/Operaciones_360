import type { ScheduledServiceStatus } from '../entities/fixed-route';
import type { WasteRequestStatus } from '../entities/waste-request';

const BOGOTA_UTC_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const COMPLETED_SERVICE_STATUSES: readonly ScheduledServiceStatus[] = ['PENDIENTE_INGRESO', 'EJECUTADO'];

export type WasteRequestOverdueCandidate = {
    status: WasteRequestStatus;
    scheduledPickupDate: string | Date | null;
    scheduledPickupTime: string | null;
    serviceStatus: ScheduledServiceStatus | null;
    serviceCompletedAt: string | Date | null;
};

function pickupDay(value: string | Date): string {
    return (typeof value === 'string' ? value : value.toISOString()).slice(0, 10);
}

function minutesOf(time: string | null): number | null {
    const match = time?.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return hours * 60 + minutes;
}

export function wasteRequestPickupDeadline(
    scheduledPickupDate: string | Date,
    scheduledPickupTime: string | null,
): Date | null {
    const dayStart = Date.parse(`${pickupDay(scheduledPickupDate)}T00:00:00Z`);
    if (Number.isNaN(dayStart)) return null;
    const minutes = minutesOf(scheduledPickupTime);
    const offset = minutes === null ? DAY_MS : minutes * MINUTE_MS;
    return new Date(dayStart + BOGOTA_UTC_OFFSET_MS + offset);
}

export function isWasteRequestOverdue(candidate: WasteRequestOverdueCandidate, now: Date): boolean {
    if (candidate.status !== 'PROGRAMADA') return false;
    if (!candidate.scheduledPickupDate || !candidate.serviceStatus) return false;
    if (candidate.serviceCompletedAt) return false;
    if (COMPLETED_SERVICE_STATUSES.includes(candidate.serviceStatus)) return false;
    const deadline = wasteRequestPickupDeadline(candidate.scheduledPickupDate, candidate.scheduledPickupTime);
    return deadline !== null && now.getTime() > deadline.getTime();
}

export function bogotaPickupCutoff(now: Date): { today: string; minutes: number } {
    const local = new Date(now.getTime() - BOGOTA_UTC_OFFSET_MS);
    return {
        today: local.toISOString().slice(0, 10),
        minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
    };
}
