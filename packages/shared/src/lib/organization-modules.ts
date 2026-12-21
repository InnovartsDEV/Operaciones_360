export const ORGANIZATION_MODULES = [
    'TMS_CORE',
    'ORDERS',
    'QUOTES',
    'CREDIT_CHECK',
    'CUSTOMER_PORTAL',
    'RECEIVING',
    'WEIGHING',
    'WASTE',
    'BILLING',
    'CARRIER_SETTLEMENT',
] as const;

export type OrganizationModuleCode = (typeof ORGANIZATION_MODULES)[number];

export const DEFAULT_NEW_ORGANIZATION_MODULES: readonly OrganizationModuleCode[] = ['TMS_CORE', 'CUSTOMER_PORTAL'];

export const ORGANIZATION_MODULE_LABELS: Record<OrganizationModuleCode, string> = {
    TMS_CORE: 'Transporte',
    ORDERS: 'Solicitudes',
    QUOTES: 'Cotización y contrato',
    CREDIT_CHECK: 'Cartera',
    CUSTOMER_PORTAL: 'Portal de clientes',
    RECEIVING: 'Citas de entrega',
    WEIGHING: 'Báscula',
    WASTE: 'Residuos',
    BILLING: 'Facturación',
    CARRIER_SETTLEMENT: 'Liquidación de transportadores',
};

export type OrganizationModuleGroup = {
    key: 'TMS' | 'POM' | 'YMS' | 'WASTE' | 'FINANCE';
    label: string;
    modules: readonly OrganizationModuleCode[];
};

export const ORGANIZATION_MODULE_GROUPS: readonly OrganizationModuleGroup[] = [
    { key: 'TMS', label: 'Transporte', modules: ['TMS_CORE'] },
    { key: 'POM', label: 'Pedidos', modules: ['ORDERS', 'QUOTES', 'CREDIT_CHECK', 'CUSTOMER_PORTAL'] },
    { key: 'YMS', label: 'Patio', modules: ['RECEIVING', 'WEIGHING'] },
    { key: 'WASTE', label: 'Residuos', modules: ['WASTE'] },
    { key: 'FINANCE', label: 'Finanzas', modules: ['BILLING', 'CARRIER_SETTLEMENT'] },
];

export const MODULES_TURNED_ON_WITH: Readonly<Partial<Record<OrganizationModuleCode, readonly OrganizationModuleCode[]>>> = {
    QUOTES: ['CUSTOMER_PORTAL'],
};

export function withCompanionModules(modules: Iterable<OrganizationModuleCode>): OrganizationModuleCode[] {
    const result = new Set(modules);
    for (const module of [...result]) {
        for (const companion of MODULES_TURNED_ON_WITH[module] ?? []) result.add(companion);
    }
    return ORGANIZATION_MODULES.filter((module) => result.has(module));
}

type ModuleRequirement = OrganizationModuleCode | readonly OrganizationModuleCode[];

export const RESOURCE_MODULE: Readonly<Record<string, ModuleRequirement>> = {
    client: 'TMS_CORE',
    tariff: 'TMS_CORE',
    vehicle: 'TMS_CORE',
    driver: 'TMS_CORE',
    transportationCompany: 'TMS_CORE',
    organizationSettings: 'TMS_CORE',
    vehicleAssignment: 'TMS_CORE',
    axleConfiguration: 'WEIGHING',
    fixedRoute: 'TMS_CORE',
    scheduledService: 'TMS_CORE',
    wasteType: 'TMS_CORE',
    disposalSite: 'TMS_CORE',
    scale: 'WEIGHING',
    weighing: 'WEIGHING',
    treatment: 'WASTE',
    wasteRequest: 'ORDERS',
    workflow: 'ORDERS',
    deliveryProposal: 'RECEIVING',
    reports: 'WASTE',
};

export const PERMISSION_MODULE: Readonly<Record<string, ModuleRequirement>> = {
    'client:invitePortal': 'CUSTOMER_PORTAL',
    'wasteRequest:negotiateTariff': ['ORDERS', 'QUOTES'],
    'wasteRequest:decideCartera': ['ORDERS', 'CREDIT_CHECK'],
};

const asList = (requirement: ModuleRequirement | undefined): OrganizationModuleCode[] =>
    requirement === undefined ? [] : typeof requirement === 'string' ? [requirement] : [...requirement];

export function modulesForPermission(resource: string, action?: string): OrganizationModuleCode[] {
    if (action) {
        const byAction = PERMISSION_MODULE[`${resource}:${action}`];
        if (byAction) return asList(byAction);
    }
    return asList(RESOURCE_MODULE[resource]);
}

export function moduleForPermission(resource: string, action?: string): OrganizationModuleCode | null {
    const modules = modulesForPermission(resource, action);
    return modules[modules.length - 1] ?? null;
}

export function isPermissionInEnabledModules(
    resource: string,
    action: string | undefined,
    enabledModules: Iterable<string>,
): boolean {
    const required = modulesForPermission(resource, action);
    if (required.length === 0) return true;
    const enabled = new Set<string>(enabledModules);
    return required.every((module) => enabled.has(module));
}

export function portalDeliveriesEnabled(enabledModules: Iterable<string>): boolean {
    const enabled = new Set<string>(enabledModules);
    return enabled.has('CUSTOMER_PORTAL') && enabled.has('RECEIVING');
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
