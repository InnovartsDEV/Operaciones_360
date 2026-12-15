import { z } from 'zod';
import {
    WORKFLOW_CODE_PATTERN,
    WORKFLOW_EFFECT_KINDS,
    WORKFLOW_EMAIL_HTML_MAX_LENGTH,
    WORKFLOW_REQUIREMENT_KINDS,
    WORKFLOW_STATE_CATEGORIES,
    WORKFLOW_TRIGGERS,
    type WorkflowDefinition,
    type WorkflowTrigger,
    type WorkflowVersionStatus,
} from './definition';

const code = z.string().regex(WORKFLOW_CODE_PATTERN, 'Código no válido: mayúsculas, números y _');
const text = z.string().trim().min(1).max(120);
const params = z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional();
const permission = z
    .string()
    .regex(/^[a-zA-Z]+:[a-zA-Z]+$/, 'Permiso no válido')
    .nullable()
    .optional();

export const workflowRequirementSchema = z.object({
    code,
    kind: z.enum(WORKFLOW_REQUIREMENT_KINDS),
    label: text,
    check: z.string().min(1).max(60).optional(),
    params,
    permission: z.string().regex(/^[a-zA-Z]+:[a-zA-Z]+$/, 'Permiso no válido').optional(),
});

export const workflowStateSchema = z.object({
    code,
    name: text,
    category: z.enum(WORKFLOW_STATE_CATEGORIES),
    clientName: z.string().trim().max(120).nullable().optional(),
    color: z.string().max(20).nullable().optional(),
    isInitial: z.boolean().optional(),
    isFinal: z.boolean().optional(),
    mainPath: z.boolean().nullable().optional(),
    requirements: z.array(workflowRequirementSchema).max(30).optional(),
});

export const workflowConditionSchema = z.object({
    check: z.string().min(1).max(60),
    params,
    negate: z.boolean().optional(),
});

export const workflowEffectSchema = z.object({
    kind: z.enum(WORKFLOW_EFFECT_KINDS),
    to: z.object({
        client: z.boolean().optional(),
        assignee: z.boolean().optional(),
        roles: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
        emails: z.array(z.string().trim().pipe(z.email('Correo no válido'))).max(20).optional(),
    }),
    subject: z.string().trim().min(1, 'El correo necesita asunto').max(200),
    body: z.string().trim().min(1, 'El correo necesita texto').max(5000),
    bodyHtml: z.string().max(WORKFLOW_EMAIL_HTML_MAX_LENGTH).optional(),
    htmlEnabled: z.boolean().optional(),
});

export const workflowTransitionSchema = z.object({
    from: code.nullable(),
    action: code,
    to: code,
    label: text,
    trigger: z.enum(WORKFLOW_TRIGGERS),
    priority: z.number().int().min(1).max(99),
    permission,
    requires: z.array(code).max(30).optional(),
    when: z.array(workflowConditionSchema).max(10).optional(),
    requiresReason: z.boolean().optional(),
    allowsLoop: z.boolean().optional(),
    effects: z.array(workflowEffectSchema).max(5).optional(),
});

export const workflowDefinitionSchema = z.object({
    entityType: z.literal('ORDER'),
    code,
    name: text,
    states: z.array(workflowStateSchema).min(1).max(60),
    transitions: z.array(workflowTransitionSchema).max(400),
});

export const workflowLayoutSchema = z.record(
    z.string(),
    z.object({ x: z.number().finite(), y: z.number().finite() }),
);
export type WorkflowLayout = z.infer<typeof workflowLayoutSchema>;

export const saveWorkflowDraftSchema = z.object({
    definition: workflowDefinitionSchema,
    layout: workflowLayoutSchema.nullable(),
});
export type SaveWorkflowDraft = z.infer<typeof saveWorkflowDraftSchema>;

export const WORKFLOW_DRAFT_SOURCES = ['PUBLISHED', 'TEMPLATE'] as const;
export const createWorkflowDraftSchema = z.object({
    from: z.enum(WORKFLOW_DRAFT_SOURCES),
    templateCode: z.string().max(60).optional(),
});
export type CreateWorkflowDraft = z.infer<typeof createWorkflowDraftSchema>;

export type WorkflowVersionSummary = {
    readonly id: string;
    readonly version: number;
    readonly status: WorkflowVersionStatus;
    readonly publishedAt: string | null;
    readonly updatedAt: string;
    readonly openOrders: number;
};

export type WorkflowSummary = {
    readonly id: string;
    readonly code: string;
    readonly name: string;
    readonly isDefault: boolean;
    readonly versions: readonly WorkflowVersionSummary[];
};

export type WorkflowVersionDetail = WorkflowVersionSummary & {
    readonly workflowId: string;
    readonly definition: WorkflowDefinition;
    readonly layout: WorkflowLayout | null;
    readonly ordersByState: Readonly<Record<string, number>>;
};

export type WorkflowEditorCatalog = {
    readonly actions: readonly {
        readonly code: string;
        readonly label: string;
        readonly triggers: readonly WorkflowTrigger[];
        readonly dedicated: boolean;
    }[];
    readonly checks: readonly { readonly key: string; readonly label: string }[];
    readonly modules: readonly string[];
    readonly permissions: readonly string[];
    readonly roles: readonly string[];
    readonly templates: readonly { readonly code: string; readonly name: string; readonly version: number }[];
};

export type WorkflowValidationResult = {
    readonly valid: boolean;
    readonly issues: readonly { readonly code: string; readonly message: string }[];
};
