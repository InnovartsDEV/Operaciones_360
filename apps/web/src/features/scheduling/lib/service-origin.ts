import type { ScheduledService } from '@repo/shared';

const NATIVE_EXTERNAL_ID_PREFIX = 'native:';

const EDITABLE_STATUSES: ScheduledService['status'][] = ['PROGRAMADO', 'CONFIRMADO'];

type OriginFields = Pick<ScheduledService, 'sourceType' | 'externalRequestId' | 'status'>;

export function isFixedRouteService(service: OriginFields) {
    return service.sourceType === 'FIXED_ROUTE';
}

export function isRequestLinkedService(service: OriginFields) {
    return (
        service.sourceType === 'AD_HOC' &&
        !!service.externalRequestId &&
        !service.externalRequestId.startsWith(NATIVE_EXTERNAL_ID_PREFIX)
    );
}

export function isServiceEditable(service: OriginFields) {
    return EDITABLE_STATUSES.includes(service.status);
}
