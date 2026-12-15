export const WORKFLOW_ENTITY_TYPES = ['ORDER'] as const;
export type WorkflowEntityType = (typeof WORKFLOW_ENTITY_TYPES)[number];

export const WORKFLOW_VERSION_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type WorkflowVersionStatus = (typeof WORKFLOW_VERSION_STATUSES)[number];

export const WORKFLOW_STATE_CATEGORIES = [
    'OPEN',
    'BLOCKED',
    'QUOTING',
    'QUOTED',
    'SCHEDULED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
] as const;
export type WorkflowStateCategory = (typeof WORKFLOW_STATE_CATEGORIES)[number];

export const WORKFLOW_TRIGGERS = ['MANUAL', 'CLIENT', 'SYSTEM'] as const;
export type WorkflowTrigger = (typeof WORKFLOW_TRIGGERS)[number];

export const WORKFLOW_REQUIREMENT_KINDS = ['AUTO', 'MANUAL'] as const;
export type WorkflowRequirementKind = (typeof WORKFLOW_REQUIREMENT_KINDS)[number];

export const WORKFLOW_CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,49}$/;

export const MODULE_ENABLED_CHECK = 'modulo-activo';

export type WorkflowParams = Readonly<Record<string, string | number | boolean>>;

export type WorkflowCondition = {
    readonly check: string;
    readonly params?: WorkflowParams;
    readonly negate?: boolean;
};

export type WorkflowRequirement = {
    readonly code: string;
    readonly kind: WorkflowRequirementKind;
    readonly label: string;
    readonly check?: string;
    readonly params?: WorkflowParams;
    readonly permission?: string;
};

export type WorkflowState = {
    readonly code: string;
    readonly name: string;
    readonly category: WorkflowStateCategory;
    readonly clientName?: string | null;
    readonly color?: string | null;
    readonly isInitial?: boolean;
    readonly isFinal?: boolean;
    readonly mainPath?: boolean | null;
    readonly requirements?: readonly WorkflowRequirement[];
};

export type WorkflowTransition = {
    readonly from: string | null;
    readonly action: string;
    readonly to: string;
    readonly label: string;
    readonly trigger: WorkflowTrigger;
    readonly priority: number;
    readonly permission?: string | null;
    readonly requires?: readonly string[];
    readonly when?: readonly WorkflowCondition[];
    readonly requiresReason?: boolean;
    readonly allowsLoop?: boolean;
    readonly effects?: readonly WorkflowEffect[];
};

export const WORKFLOW_EFFECT_KINDS = ['send-email'] as const;
export type WorkflowEffectKind = (typeof WORKFLOW_EFFECT_KINDS)[number];

export const WORKFLOW_EMAIL_VARIABLES = {
    folio: 'Folio de la solicitud',
    cliente: 'Nombre del cliente',
    etapa: 'Etapa a la que pasa',
    etapa_anterior: 'Etapa de la que sale',
    accion: 'Nombre de la salida',
    motivo: 'Motivo escrito al tomar la salida',
    responsable: 'Responsable asignado',
    empresa: 'Nombre de la empresa',
} as const;
export type WorkflowEmailVariable = keyof typeof WORKFLOW_EMAIL_VARIABLES;

export type WorkflowEmailRecipients = {
    readonly client?: boolean;
    readonly assignee?: boolean;
    readonly roles?: readonly string[];
    readonly emails?: readonly string[];
};

export const WORKFLOW_EMAIL_HTML_MAX_LENGTH = 100_000;

export type WorkflowEffect = {
    readonly kind: WorkflowEffectKind;
    readonly to: WorkflowEmailRecipients;
    readonly subject: string;
    readonly body: string;
    readonly bodyHtml?: string;
    readonly htmlEnabled?: boolean;
};

const WORKFLOW_EMAIL_VARIABLE_PATTERN = /\{\{\s*([a-z_]+)\s*\}\}|\{([a-z_]+)\}/g;

function renderWorkflowTemplate(
    template: string,
    values: Readonly<Partial<Record<WorkflowEmailVariable, string | null | undefined>>>,
    transform: (value: string) => string,
): string {
    return template.replace(
        WORKFLOW_EMAIL_VARIABLE_PATTERN,
        (match, doubleKey: string | undefined, singleKey: string | undefined) => {
            const key = doubleKey ?? singleKey;
            if (!key || !(key in WORKFLOW_EMAIL_VARIABLES)) return match;
            return transform(values[key as WorkflowEmailVariable] ?? '');
        },
    );
}

export function renderWorkflowText(
    template: string,
    values: Readonly<Partial<Record<WorkflowEmailVariable, string | null | undefined>>>,
): string {
    return renderWorkflowTemplate(template, values, (value) => value);
}

export function escapeWorkflowHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function renderWorkflowHtml(
    template: string,
    values: Readonly<Partial<Record<WorkflowEmailVariable, string | null | undefined>>>,
): string {
    return renderWorkflowTemplate(template, values, escapeWorkflowHtml);
}

export function hasRecipients(to: WorkflowEmailRecipients): boolean {
    return !!to.client || !!to.assignee || (to.roles?.length ?? 0) > 0 || (to.emails?.length ?? 0) > 0;
}

export type WorkflowDefinition = {
    readonly entityType: WorkflowEntityType;
    readonly code: string;
    readonly name: string;
    readonly states: readonly WorkflowState[];
    readonly transitions: readonly WorkflowTransition[];
};

export type WorkflowActionSpec = {
    readonly label: string;
    readonly triggers: readonly WorkflowTrigger[];
    readonly dedicated: boolean;
};

export type WorkflowCheckSpec = {
    readonly label: string;
    readonly params?: readonly string[];
};

export type WorkflowCatalog = {
    readonly actions: Readonly<Record<string, WorkflowActionSpec>>;
    readonly checks: Readonly<Record<string, WorkflowCheckSpec>>;
    readonly modules: readonly string[];
};
