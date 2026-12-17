export const ORGANIZATION_READINESS_GROUPS = ['CATALOGS', 'OPERATION', 'MODULES', 'BRANDING'] as const;
export type OrganizationReadinessGroup = (typeof ORGANIZATION_READINESS_GROUPS)[number];

export const ORGANIZATION_READINESS_GROUP_LABELS: Record<OrganizationReadinessGroup, string> = {
    CATALOGS: 'Catálogos',
    OPERATION: 'Datos para operar',
    MODULES: 'Servicios activos',
    BRANDING: 'Marca',
};

export type OrganizationReadinessItem = {
    key: string;
    group: OrganizationReadinessGroup;
    label: string;
    description: string;
    ready: boolean;
    required: boolean;
    count?: number;
};

export type OrganizationReadiness = {
    organizationId: string;
    ready: boolean;
    missingStandardCatalogs: boolean;
    items: OrganizationReadinessItem[];
};

export type StandardCatalogsResult = {
    created: { typeCode: string; codes: string[] }[];
};
