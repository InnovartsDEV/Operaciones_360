export const driverPortalKeys = {
    all: ['driver-portal'] as const,
    profile: () => [...driverPortalKeys.all, 'profile'] as const,
    today: () => [...driverPortalKeys.all, 'today'] as const,
    upcoming: () => [...driverPortalKeys.all, 'upcoming'] as const,
    history: (page: number, pageSize: number) =>
        [...driverPortalKeys.all, 'history', page, pageSize] as const,
    notifications: () => [...driverPortalKeys.all, 'notifications'] as const,
    support: () => [...driverPortalKeys.all, 'support'] as const,
    routes: () => [...driverPortalKeys.all, 'routes'] as const,
    route: (id: string) => [...driverPortalKeys.all, 'routes', id] as const,
    services: () => [...driverPortalKeys.all, 'services'] as const,
    service: (id: string) => [...driverPortalKeys.all, 'services', id] as const,
    wasteTypes: (serviceId: string) => [...driverPortalKeys.all, 'services', serviceId, 'waste-types'] as const,
    measurementUnits: () => [...driverPortalKeys.all, 'measurement-units'] as const,
    vehicle: () => [...driverPortalKeys.all, 'vehicle'] as const,
    vehicleDepartures: () => [...driverPortalKeys.all, 'vehicle', 'departures'] as const,
    disposal: () => [...driverPortalKeys.all, 'disposal'] as const,
};

export const driverMutationKeys = {
    all: ['driver-portal-mutation'] as const,
    advance: ['driver-portal-mutation', 'advance'] as const,
    collection: ['driver-portal-mutation', 'collection'] as const,
    startRoute: ['driver-portal-mutation', 'start-route'] as const,
    vehicleDeparture: ['driver-portal-mutation', 'vehicle-departure'] as const,
    unload: ['driver-portal-mutation', 'unload'] as const,
};

export function isDriverMutationKey(key: readonly unknown[] | undefined) {
    return key?.[0] === driverMutationKeys.all[0];
}
