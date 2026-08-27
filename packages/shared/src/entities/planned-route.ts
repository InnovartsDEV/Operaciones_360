import type { ScheduledServiceSource } from './fixed-route';

export type PlannedStopLocationSource = 'stop' | 'request' | 'client_estimate';

export type PlannedStop = {
    sequence: number;
    scheduledServiceId: string;
    sourceType: ScheduledServiceSource;
    fixedRouteId: string | null;
    fixedRouteName: string | null;
    fixedRouteStopId: string | null;
    fixedRouteOrder: number | null;
    clientId: string | null;
    clientName: string | null;
    label: string | null;
    serviceNumber: string | null;
    pickupTime: string | null;
    durationMinutes: number | null;
    estimatedLoad: number | null;
    address: string | null;
    lat: number;
    lng: number;
    locationSource: PlannedStopLocationSource;
};

export type UnplottedStopReason = 'no_coordinates' | 'no_client' | 'estimate_limit';

export type UnplottedStop = {
    scheduledServiceId: string;
    sourceType: ScheduledServiceSource;
    clientId: string | null;
    clientName: string | null;
    label: string | null;
    serviceNumber: string | null;
    pickupTime: string | null;
    reason: UnplottedStopReason;
};

export type PlannedRouteSummary = {
    id: string;
    name: string | null;
    disposalSiteId: string | null;
};

export type PlannedRoute = {
    date: string;
    vehicleId: string;
    stops: PlannedStop[];
    unplotted: UnplottedStop[];
    routes: PlannedRouteSummary[];
};
