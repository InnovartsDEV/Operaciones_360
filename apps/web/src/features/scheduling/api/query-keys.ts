export const schedulingKeys = {
    vehicles: () => ['vehicles'] as const,
    fleetSettings: () => ['organization', 'fleet-settings'] as const,
    vehiclesByOwner: (owner: string) =>
        (owner === 'bioger' ? ['vehicles'] : ['vehicles', 'owner', owner]) as readonly string[],
    driversByOwner: (owner: string) =>
        (owner === 'bioger' ? ['drivers'] : ['drivers', 'owner', owner]) as readonly string[],
    vehicle: (id: string) => ['vehicles', id] as const,
    vehicleTechnicalSheet: (id: string) => ['vehicles', id, 'technical-sheet'] as const,
    drivers: () => ['drivers'] as const,
    driverCrewMembers: () => ['driver-crew-members'] as const,
    transportationCompanies: () => ['transportation-companies'] as const,
    vehicleAssignments: () => ['vehicle-assignments'] as const,
    fixedRoutes: () => ['fixed-routes'] as const,
    fixedRouteWasteTypes: (clientId: string, date: string) =>
        ['fixed-routes', 'client-waste-types', clientId, date] as const,
    clientFinalDestinations: (clientIds: string[]) =>
        ['fixed-routes', 'client-final-destinations', [...clientIds].sort()] as const,
    routeSchedule: () => ['route-schedule'] as const,
    routeScheduleWeek: (startIso: string) => ['route-schedule', 'week', startIso] as const,
    routeScheduleServicesAll: () => ['route-schedule', 'services'] as const,
    routeScheduleServices: (params: object) => ['route-schedule', 'services', params] as const,
    routeScheduleSummary: (startIso: string) => ['route-schedule', 'summary', startIso] as const,
    routeScheduleDetail: (serviceId: string) => ['route-schedule', 'detail', serviceId] as const,
    plannedRoute: (date: string, vehicleId: string) =>
        ['route-schedule', 'planned-stops', date, vehicleId] as const,
    serviceWeighingInfo: (serviceId: string) =>
        ['scheduled-services', 'weighing-info', serviceId] as const,
    clientWasteTypes: (clientId: string, serviceDate: string) =>
        ['scheduled-services', 'client-waste-types', clientId, serviceDate] as const,
    vehicleAvailability: (
        vehicleId: string,
        date: string,
        pickupTime?: string,
        estimatedLoad?: number,
    ) =>
        ['vehicles', vehicleId, 'availability', date, pickupTime, estimatedLoad] as const,
};
