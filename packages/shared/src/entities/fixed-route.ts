export type FixedRouteStop = {
    id: string;
    fixedRouteId: string;
    clientId: string;
    address: string | null;
    lat: number | null;
    lng: number | null;
    order: number;
    createdAt: string;
    wasteTypes: { id: string; name: string }[];
};

export type FixedRouteWasteTypeOptions = {
    source: 'TARIFA' | 'CATALOGO';
    items: {
        id: string;
        code: string;
        name: string;
        hazardous: boolean;
        ordinary: boolean;
        disposalSiteIds: string[];
    }[];
    total: number;
    defaultIds: string[];
};

export type FixedRouteCrewMember = {
    id: string;
    name: string;
    documentNumber: string;
    role: string | null;
    email: string | null;
};

export type FixedRoute = {
    id: string;
    organizationId: string;
    vehicleId: string;
    driverId: string;
    disposalSiteId: string | null;
    zoneId: string | null;
    name: string | null;
    weekdays: string[];
    startDate: string | null;
    endDate: string | null;
    isActive: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    stops: FixedRouteStop[];
    crew: FixedRouteCrewMember[];
};

export type ClientRecurringReference = {
    weekdays: string[];
    startDate: string | null;
    frequencyLabel: string | null;
    address: string | null;
    lat: number | null;
    lng: number | null;
    clientAddress: string | null;
};

export type RouteExclusion = {
    id: string;
    organizationId: string;
    fixedRouteStopId: string;
    date: string;
    reason: string | null;
    createdAt: string;
};

export type ScheduledServiceSource = 'FIXED_ROUTE' | 'AD_HOC';
export type ScheduledServiceStatus =
    | 'PROGRAMADO'
    | 'CONFIRMADO'
    | 'EN_RUTA'
    | 'RECOLECTANDO'
    | 'PENDIENTE_INGRESO'
    | 'EJECUTADO'
    | 'CANCELADO';
export const SCHEDULED_SERVICE_COMPLETED_STATUSES: readonly ScheduledServiceStatus[] = ['PENDIENTE_INGRESO', 'EJECUTADO'];
export function isScheduledServiceCompleted(status: ScheduledServiceStatus): boolean {
    return SCHEDULED_SERVICE_COMPLETED_STATUSES.includes(status);
}
export type ScheduledServicePriority = 'BAJA' | 'MEDIA' | 'ALTA' | 'URGENTE';
export type ScheduledServiceExecutionResult = 'EJECUTADO' | 'PARCIAL' | 'NO_EJECUTADO';

export type ScheduledServiceDischarge = {
    id: string;
    consecutive: number;
    wasteTypeId: string;
    quantity: number;
    measurementUnitId: string | null;
};

export type ScheduledServiceResult = {
    id: string;
    scheduledServiceId: string;
    executionResult: ScheduledServiceExecutionResult;
    servicesAttendedCount: number;
    manifestNumber?: string | null;
    receivedByName?: string | null;
    receivedByDocument?: string | null;
    signature?: { id: string; mimeType: string } | null;
    recordedAt: string;
    recordedByMemberId: string | null;
    discharges: ScheduledServiceDischarge[];
};

export type ScheduledServiceCrewMember = {
    id: string;
    name: string;
    documentNumber: string;
    role: string | null;
    email: string | null;
};

export type ScheduleOutOfContractStop = {
    fixedRouteId: string;
    fixedRouteName: string | null;
    fixedRouteStopId: string;
    clientId: string;
    clientName: string | null;
};

export type ScheduledService = {
    id: string;
    organizationId: string;
    sourceType: ScheduledServiceSource;
    status: ScheduledServiceStatus;
    priority: ScheduledServicePriority;
    fixedRouteId: string | null;
    fixedRouteStopId: string | null;
    vehicleId: string;
    clientId: string | null;
    clientName?: string | null;
    rescheduledFrom?: string | null;
    driverId: string | null;
    serviceDate: string;
    pickupTime: string | null;
    driverName: string | null;
    label: string | null;
    estimatedLoad: number | null;
    serviceNumber: string | null;
    notificationEmail?: string | null;
    externalRequestId: string | null;
    isClientDelivery?: boolean;
    completedAt: string | null;
    createdAt: string;
    result?: ScheduledServiceResult | null;
    crew: ScheduledServiceCrewMember[];
    wasteTypes: { id: string; name: string }[];
};
