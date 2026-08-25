export const schedulingKeys = {
    vehicles: () => ['vehicles'] as const,
    drivers: () => ['drivers'] as const,
    transportationCompanies: () => ['transportation-companies'] as const,
    vehicleAssignments: () => ['vehicle-assignments'] as const,
    fixedRoutes: () => ['fixed-routes'] as const,
    routeScheduleWeek: (startIso: string) => ['route-schedule', 'week', startIso] as const,
};
