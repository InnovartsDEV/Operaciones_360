import type { ScheduledService } from '@repo/shared';

const EDITABLE_STATUSES: ScheduledService['status'][] = ['PROGRAMADO', 'CONFIRMADO'];

type OriginFields = Pick<ScheduledService, 'sourceType' | 'externalRequestId' | 'status'>;

export function isFixedRouteService(service: OriginFields) {
    return service.sourceType === 'FIXED_ROUTE';
}

export function isRequestLinkedService(service: OriginFields) {
    return service.sourceType === 'AD_HOC' && !!service.externalRequestId;
}

export function isServiceEditable(service: OriginFields) {
    return EDITABLE_STATUSES.includes(service.status);
}
