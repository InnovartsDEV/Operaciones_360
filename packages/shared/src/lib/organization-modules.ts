export const ORGANIZATION_MODULES = [
    'TMS_CORE',
    'WEIGHING',
    'WASTE',
    'CUSTOMER_PORTAL',
    'BILLING',
    'CARRIER_SETTLEMENT',
] as const;

export type OrganizationModuleCode = (typeof ORGANIZATION_MODULES)[number];

export const DEFAULT_NEW_ORGANIZATION_MODULES: readonly OrganizationModuleCode[] = ['TMS_CORE'];

export const ORGANIZATION_MODULE_LABELS: Record<OrganizationModuleCode, string> = {
    TMS_CORE: 'Transporte',
    WEIGHING: 'Báscula',
    WASTE: 'Residuos',
    CUSTOMER_PORTAL: 'Portal de clientes',
    BILLING: 'Facturación',
    CARRIER_SETTLEMENT: 'Liquidación de transportadores',
};

export const RESOURCE_MODULE: Readonly<Record<string, OrganizationModuleCode>> = {
    client: 'TMS_CORE',
    tariff: 'TMS_CORE',
    vehicle: 'TMS_CORE',
    driver: 'TMS_CORE',
    transportationCompany: 'TMS_CORE',
    vehicleAssignment: 'TMS_CORE',
    axleConfiguration: 'WEIGHING',
    fixedRoute: 'TMS_CORE',
    scheduledService: 'TMS_CORE',
    wasteType: 'TMS_CORE',
    disposalSite: 'TMS_CORE',
    scale: 'WEIGHING',
    weighing: 'WEIGHING',
    treatment: 'WASTE',
    wasteRequest: 'TMS_CORE',
    deliveryProposal: 'WASTE',
    reports: 'WASTE',
};

export const PERMISSION_MODULE: Readonly<Record<string, OrganizationModuleCode>> = {
    'client:invitePortal': 'CUSTOMER_PORTAL',
};

export function moduleForPermission(resource: string, action?: string): OrganizationModuleCode | null {
    if (action) {
        const byAction = PERMISSION_MODULE[`${resource}:${action}`];
        if (byAction) return byAction;
    }
    return RESOURCE_MODULE[resource] ?? null;
}

export function isPermissionInEnabledModules(
    resource: string,
    action: string | undefined,
    enabledModules: Iterable<string>,
): boolean {
    const required = moduleForPermission(resource, action);
    if (!required) return true;
    for (const module of enabledModules) {
        if (module === required) return true;
    }
    return false;
}

export function arePermissionsInEnabledModules(
    permissions: Record<string, readonly string[]>,
    enabledModules: Iterable<string>,
): boolean {
    const enabled = [...enabledModules];
    return Object.entries(permissions).every(([resource, actions]) =>
        actions.length === 0
            ? isPermissionInEnabledModules(resource, undefined, enabled)
            : actions.every((action) => isPermissionInEnabledModules(resource, action, enabled)),
    );
}

export function filterGrantedByModules(granted: Iterable<string>, enabledModules: Iterable<string>): Set<string> {
    const enabled = [...enabledModules];
    const result = new Set<string>();
    for (const key of granted) {
        const separator = key.indexOf(':');
        const resource = separator === -1 ? key : key.slice(0, separator);
        const action = separator === -1 ? undefined : key.slice(separator + 1);
        if (isPermissionInEnabledModules(resource, action, enabled)) result.add(key);
    }
    return result;
}
