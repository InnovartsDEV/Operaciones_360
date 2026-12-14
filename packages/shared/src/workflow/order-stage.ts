import type { WorkflowStateCategory } from './definition';

export type OrderWorkflowStateRef = {
    readonly code: string;
    readonly name: string;
    readonly clientName: string | null;
    readonly category: WorkflowStateCategory;
    readonly color: string | null;
};

export type OrderWorkflowManualExit = {
    readonly action: string;
    readonly label: string;
    readonly to: string;
    readonly permission: string | null;
    readonly requiresReason: boolean;
};

export type OrderWorkflowStage = OrderWorkflowStateRef & {
    readonly isInitial: boolean;
    readonly isFinal: boolean;
    readonly actions: readonly string[];
    readonly manualExits: readonly OrderWorkflowManualExit[];
};

export type OrderWorkflowStages = {
    readonly workflowVersionId: string;
    readonly code: string;
    readonly name: string;
    readonly states: readonly OrderWorkflowStage[];
};

export type OrderStatusHistoryEntry = {
    readonly id: string;
    readonly changedAt: string;
    readonly changedByName: string | null;
    readonly trigger: 'MANUAL' | 'CLIENT' | 'SYSTEM' | null;
    readonly action: string | null;
    readonly actionLabel: string | null;
    readonly from: { readonly code: string; readonly name: string } | null;
    readonly to: { readonly code: string; readonly name: string };
    readonly reason: string | null;
};

export const ORDER_STAGE_TONES = ['red', 'rose', 'yellow', 'amber', 'orange', 'sky', 'teal', 'emerald', 'zinc'] as const;
export type OrderStageTone = (typeof ORDER_STAGE_TONES)[number];

export const ORDER_PENDING_SCHEDULING = {
    key: 'PENDIENTE_PROGRAMACION',
    label: 'Pendiente de programación',
    tone: 'orange',
} as const;

export const ORDER_STAGE_CATEGORY_ORDER: readonly WorkflowStateCategory[] = [
    'OPEN',
    'BLOCKED',
    'QUOTING',
    'QUOTED',
    'SCHEDULED',
    'IN_PROGRESS',
    'COMPLETED',
    'CANCELLED',
];

export function asOrderStageTone(color: string | null | undefined): OrderStageTone {
    return ORDER_STAGE_TONES.includes(color as OrderStageTone) ? (color as OrderStageTone) : 'zinc';
}

export type OrderStageDisplay = {
    readonly key: string;
    readonly label: string;
    readonly tone: OrderStageTone;
};

export function orderStageDisplay(
    order: {
        readonly workflowState: OrderWorkflowStateRef;
        readonly pendienteDeProgramacion?: boolean | null;
    },
    options: { readonly audience?: 'staff' | 'client' } = {},
): OrderStageDisplay {
    const stage = order.workflowState;
    if (isOrderInProgressCategory(stage.category) && order.pendienteDeProgramacion) {
        return { key: ORDER_PENDING_SCHEDULING.key, label: ORDER_PENDING_SCHEDULING.label, tone: ORDER_PENDING_SCHEDULING.tone };
    }
    return {
        key: stage.code,
        label: options.audience === 'client' ? (stage.clientName ?? stage.name) : stage.name,
        tone: asOrderStageTone(stage.color),
    };
}

export function orderDisplayStages(
    stages: readonly OrderWorkflowStateRef[],
    options: { readonly audience?: 'staff' | 'client' } = {},
): OrderStageDisplay[] {
    const result: OrderStageDisplay[] = [];
    let pendingAdded = false;
    for (const stage of stages) {
        if (!pendingAdded && isOrderInProgressCategory(stage.category)) {
            result.push({ ...ORDER_PENDING_SCHEDULING });
            pendingAdded = true;
        }
        result.push({
            key: stage.code,
            label: options.audience === 'client' ? (stage.clientName ?? stage.name) : stage.name,
            tone: asOrderStageTone(stage.color),
        });
    }
    return result;
}

export const ORDER_IN_PROGRESS_CATEGORIES: readonly WorkflowStateCategory[] = ['SCHEDULED', 'IN_PROGRESS'];

export const ORDER_CLOSED_CATEGORIES: readonly WorkflowStateCategory[] = ['COMPLETED', 'CANCELLED'];

export const ORDER_CONTRACTED_CATEGORIES: readonly WorkflowStateCategory[] = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'];

export function isOrderInProgressCategory(category: WorkflowStateCategory): boolean {
    return ORDER_IN_PROGRESS_CATEGORIES.includes(category);
}

export function isOrderInProgress(order: { readonly workflowState: { readonly category: WorkflowStateCategory } }): boolean {
    return isOrderInProgressCategory(order.workflowState.category);
}

export function isOrderClosedCategory(category: WorkflowStateCategory): boolean {
    return ORDER_CLOSED_CATEGORIES.includes(category);
}
