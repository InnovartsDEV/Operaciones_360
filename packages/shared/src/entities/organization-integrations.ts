export const INTEGRATION_SECRET_MASK = '••••••';

export type SiesaSettings = {
    enabled: boolean;
    baseUrl: string | null;
    idCompania: string | null;
    conniKey: string | null;
    conniToken: string | null;
    clientsQueryDescription: string;
    accountStatementQueryDescription: string;
    clientNitField: string | null;
    timeoutMs: number;
};

export const SIESA_DEFAULT_CLIENTS_QUERY = 'TerceroCliente';
export const SIESA_DEFAULT_ACCOUNT_STATEMENT_QUERY = 'EstadoDeCuentas';
export const SIESA_DEFAULT_TIMEOUT_MS = 60000;

export type TemplateEngineOperation =
    | 'QUOTE'
    | 'CONTRACT'
    | 'CONTRACT_FULL_CYCLE'
    | 'CONTRACT_DISPOSAL';

export const TEMPLATE_ENGINE_OPERATIONS: readonly TemplateEngineOperation[] = [
    'QUOTE',
    'CONTRACT',
    'CONTRACT_FULL_CYCLE',
    'CONTRACT_DISPOSAL',
];

export function templateEngineOperationsForOrganization(
    organizationSlug: string | null | undefined,
): TemplateEngineOperation[] {
    return organizationSlug === 'bioger'
        ? ['QUOTE', 'CONTRACT']
        : ['QUOTE', 'CONTRACT_FULL_CYCLE', 'CONTRACT_DISPOSAL'];
}

export const TEMPLATE_ENGINE_OPERATION_LABELS: Record<TemplateEngineOperation, string> = {
    QUOTE: 'Cotización',
    CONTRACT: 'Contrato',
    CONTRACT_FULL_CYCLE: 'Contrato con transporte',
    CONTRACT_DISPOSAL: 'Contrato sin transporte',
};

export type TemplateEngineSelectedTemplate = {
    templateId: string;
    code: string | null;
    name: string | null;
    serie: string | null;
};

export type TemplateEngineSettings = {
    apiKey: string | null;
    templates: Record<TemplateEngineOperation, TemplateEngineSelectedTemplate | null>;
};

export type TemplateEngineAvailableTemplate = {
    id: string;
    code: string | null;
    name: string;
    publishedVersion: number | null;
};

export type TemplateEngineTestResult = {
    operation: TemplateEngineOperation;
    configured: boolean;
    valid: boolean;
    numbering: 'AUTOMATICO' | 'CONTRATO' | null;
    serieMissing: boolean;
    errors: { field: string; message: string }[];
    message: string | null;
};
