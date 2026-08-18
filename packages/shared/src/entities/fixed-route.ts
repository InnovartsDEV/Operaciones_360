export type FixedRouteStop = {
    id: string;
    fixedRouteId: string;
    clientId: string;
    lat: number | null;
    lng: number | null;
    order: number;
    createdAt: string;
};

export type FixedRoute = {
    id: string;
    organizationId: string;
    vehicleId: string;
    disposalSiteId: string | null;
    name: string | null;
    weekdays: string[];
    isActive: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    stops: FixedRouteStop[];
};

export type RouteExclusion = {
    id: string;
    organizationId: string;
    fixedRouteStopId: string;
    date: string;
    reason: string | null;
    createdAt: string;
};

export type ScheduledService = {
    id: string;
    organizationId: string;
    fixedRouteId: string;
    fixedRouteStopId: string;
    vehicleId: string;
    clientId: string;
    serviceDate: string;
    createdAt: string;
};
