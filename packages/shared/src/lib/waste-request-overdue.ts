import type { ScheduledServiceStatus } from '../entities/fixed-route';
import type { WorkflowStateCategory } from '../workflow/definition';
import { isOrderInProgressCategory } from '../workflow/order-stage';

const BOGOTA_UTC_OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const COMPLETED_SERVICE_STATUSES: readonly ScheduledServiceStatus[] = ['PENDIENTE_INGRESO', 'EJECUTADO'];

export type WasteRequestOverdueService = {
    serviceDate: string | Date;
    pickupTime: string | null;
    status: ScheduledServiceStatus;
    completedAt: string | Date | null;
};

export type WasteRequestOverdueCandidate = {
    category: WorkflowStateCategory;
    services: readonly WasteRequestOverdueService[];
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
    pickupDate: string | Date,
    pickupTime: string | null,
): Date | null {
    const dayStart = Date.parse(`${pickupDay(pickupDate)}T00:00:00Z`);
    if (Number.isNaN(dayStart)) return null;
    const minutes = minutesOf(pickupTime);
    const offset = minutes === null ? DAY_MS : minutes * MINUTE_MS;
    return new Date(dayStart + BOGOTA_UTC_OFFSET_MS + offset);
}

function isPendingService(service: WasteRequestOverdueService): boolean {
    if (service.status === 'CANCELADO' || service.completedAt) return false;
    return !COMPLETED_SERVICE_STATUSES.includes(service.status);
}

export function isWasteRequestServiceOverdue(service: WasteRequestOverdueService, now: Date): boolean {
    if (!isPendingService(service)) return false;
    const deadline = wasteRequestPickupDeadline(service.serviceDate, service.pickupTime);
    return deadline !== null && now.getTime() > deadline.getTime();
}

export function isWasteRequestOverdue(candidate: WasteRequestOverdueCandidate, now: Date): boolean {
    if (!isOrderInProgressCategory(candidate.category)) return false;
    return candidate.services.some((service) => isWasteRequestServiceOverdue(service, now));
}

export function nextWasteRequestService<T extends WasteRequestOverdueService>(services: readonly T[]): T | null {
    const sortKey = (service: T) => `${pickupDay(service.serviceDate)} ${service.pickupTime ?? '99:99'}`;
    return [...services.filter(isPendingService)].sort((a, b) => sortKey(a).localeCompare(sortKey(b)))[0] ?? null;
}

export function bogotaPickupCutoff(now: Date): { today: string; minutes: number } {
    const local = new Date(now.getTime() - BOGOTA_UTC_OFFSET_MS);
    return {
        today: local.toISOString().slice(0, 10),
        minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
    };
}
