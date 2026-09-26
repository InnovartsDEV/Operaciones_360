export const schedulingKeys = {
    vehicles: () => ['vehicles'] as const,
    vehicle: (id: string) => ['vehicles', id] as const,
    drivers: () => ['drivers'] as const,
    driverCrewMembers: () => ['driver-crew-members'] as const,
    transportationCompanies: () => ['transportation-companies'] as const,
    vehicleAssignments: () => ['vehicle-assignments'] as const,
    fixedRoutes: () => ['fixed-routes'] as const,
    clientFinalDestinations: (clientIds: string[]) =>
        ['fixed-routes', 'client-final-destinations', [...clientIds].sort()] as const,
    routeScheduleWeek: (startIso: string) => ['route-schedule', 'week', startIso] as const,
    plannedRoute: (date: string, vehicleId: string) =>
        ['route-schedule', 'planned-stops', date, vehicleId] as const,
    vehicleAvailability: (
        vehicleId: string,
        date: string,
        pickupTime?: string,
        durationMinutes?: number,
        estimatedLoad?: number,
    ) =>
        ['vehicles', vehicleId, 'availability', date, pickupTime, durationMinutes, estimatedLoad] as const,
};
