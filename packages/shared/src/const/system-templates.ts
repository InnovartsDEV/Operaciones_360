export const SYSTEM_TEMPLATE_CATEGORIES = {
    COTIZACIONES: 'COTIZACIONES',
    CONTRATOS: 'CONTRATOS',
} as const;

export type SystemTemplateCategory =
    (typeof SYSTEM_TEMPLATE_CATEGORIES)[keyof typeof SYSTEM_TEMPLATE_CATEGORIES];

export const SYSTEM_TEMPLATE_OPERATIONS = {
    QUOTE: 'QUOTE',
    CONTRACT: 'CONTRACT',
    CONTRACT_DISPOSAL: 'CONTRACT_DISPOSAL',
    CONTRACT_FULL_CYCLE: 'CONTRACT_FULL_CYCLE',
} as const;

export type SystemTemplateOperation =
    (typeof SYSTEM_TEMPLATE_OPERATIONS)[keyof typeof SYSTEM_TEMPLATE_OPERATIONS];

export type SystemTemplateDefinition = {
    code: string;
    category: SystemTemplateCategory;
    operation: SystemTemplateOperation;
    serie: string;
};

export const SYSTEM_TEMPLATES = {
    COTIZACION_PAB: {
        code: 'COTIZACION_PAB',
        category: SYSTEM_TEMPLATE_CATEGORIES.COTIZACIONES,
        operation: SYSTEM_TEMPLATE_OPERATIONS.QUOTE,
        serie: 'COT-',
    },
    CONTRATO_PAB: {
        code: 'CONTRATO_PAB',
        category: SYSTEM_TEMPLATE_CATEGORIES.CONTRATOS,
        operation: SYSTEM_TEMPLATE_OPERATIONS.CONTRACT,
        serie: 'PAB-',
    },
    CONTRATO_DISPOSICION_FINAL: {
        code: 'CONTRATO_DISPOSICION_FINAL',
        category: SYSTEM_TEMPLATE_CATEGORIES.CONTRATOS,
        operation: SYSTEM_TEMPLATE_OPERATIONS.CONTRACT_DISPOSAL,
        serie: 'BIO-',
    },
    CONTRATO_CICLO_COMPLETO: {
        code: 'CONTRATO_CICLO_COMPLETO',
        category: SYSTEM_TEMPLATE_CATEGORIES.CONTRATOS,
        operation: SYSTEM_TEMPLATE_OPERATIONS.CONTRACT_FULL_CYCLE,
        serie: 'BIO-',
    },
} as const satisfies Record<string, SystemTemplateDefinition>;

export type SystemTemplateCode = keyof typeof SYSTEM_TEMPLATES;

export const SYSTEM_TEMPLATE_BY_OPERATION: Record<SystemTemplateOperation, SystemTemplateCode> = {
    QUOTE: 'COTIZACION_PAB',
    CONTRACT: 'CONTRATO_PAB',
    CONTRACT_DISPOSAL: 'CONTRATO_DISPOSICION_FINAL',
    CONTRACT_FULL_CYCLE: 'CONTRATO_CICLO_COMPLETO',
};

export const BIOGER_ORGANIZATION_SLUG = 'bioger';

export function usesUnifiedContract(
    organizationSlug: string | null | undefined,
): boolean {
    return organizationSlug === BIOGER_ORGANIZATION_SLUG;
}
