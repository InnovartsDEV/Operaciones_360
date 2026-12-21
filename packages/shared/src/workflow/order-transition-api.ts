import { z } from 'zod';
import { WORKFLOW_CODE_PATTERN, type WorkflowRequirementKind, type WorkflowStateCategory } from './definition';
import type { OrderWorkflowStateRef } from './order-stage';

export const applyOrderTransitionSchema = z.object({
    action: z.string().regex(WORKFLOW_CODE_PATTERN, 'Acción no válida.'),
    reason: z.string().trim().min(1).max(500).optional(),
});
export type ApplyOrderTransition = z.infer<typeof applyOrderTransitionSchema>;

export const markOrderRequirementSchema = z.object({
    note: z.string().trim().min(1).max(500).optional(),
});
export type MarkOrderRequirement = z.infer<typeof markOrderRequirementSchema>;

export type OrderWorkflowRequirementView = {
    readonly code: string;
    readonly label: string;
    readonly kind: WorkflowRequirementKind;
    readonly met: boolean | null;
    readonly permission: string | null;
    readonly checkedAt: string | null;
    readonly checkedByUserId: string | null;
    readonly note: string | null;
};

export type OrderWorkflowActionView = {
    readonly action: string;
    readonly label: string;
    readonly to: string;
    readonly toName: string;
    readonly requiresReason: boolean;
    readonly permission: string | null;
    readonly allowed: boolean;
    readonly missing: readonly { readonly code: string; readonly label: string }[];
};

export type OrderWorkflowView = {
    readonly status: string;
    readonly name: string;
    readonly category: WorkflowStateCategory;
    readonly workflowVersionId: string;
    readonly stages: readonly OrderWorkflowStateRef[];
    readonly offeredActions: readonly string[];
    readonly requirements: readonly OrderWorkflowRequirementView[];
    readonly actions: readonly OrderWorkflowActionView[];
};
