import {
    MODULE_ENABLED_CHECK,
    ORGANIZATION_MODULE_LABELS,
    type OrderStageTone,
    type OrganizationModuleCode,
    type WorkflowCondition,
    type WorkflowEditorCatalog,
    type WorkflowStateCategory,
    type WorkflowTransition,
    type WorkflowTrigger,
} from '@repo/shared';
import { ACTION_LABELS, RESOURCE_LABELS } from '@/features/core/roles/components/RoleForm';

export const CATEGORY_LABEL: Record<WorkflowStateCategory, string> = {
    OPEN: 'Abierta',
    BLOCKED: 'En espera',
    QUOTING: 'Cotización',
    QUOTED: 'Cotizada',
    SCHEDULED: 'Programación',
    IN_PROGRESS: 'En curso',
    COMPLETED: 'Terminada',
    CANCELLED: 'Cancelada',
};

export const CATEGORY_HINT: Record<WorkflowStateCategory, string> = {
    OPEN: 'Recién registrada, nadie la ha revisado',
    BLOCKED: 'Detenida hasta que se resuelva algo',
    QUOTING: 'Se prepara la cotización',
    QUOTED: 'Se espera la respuesta del cliente',
    SCHEDULED: 'Aceptada: se programa el servicio',
    IN_PROGRESS: 'El servicio se está prestando',
    COMPLETED: 'El servicio se cumplió',
    CANCELLED: 'No se va a hacer',
};

export const CATEGORY_TONE: Record<WorkflowStateCategory, OrderStageTone> = {
    OPEN: 'yellow',
    BLOCKED: 'red',
    QUOTING: 'amber',
    QUOTED: 'sky',
    SCHEDULED: 'emerald',
    IN_PROGRESS: 'teal',
    COMPLETED: 'zinc',
    CANCELLED: 'rose',
};

export const TRIGGER_LABEL: Record<WorkflowTrigger, string> = {
    MANUAL: 'Persona',
    CLIENT: 'Cliente',
    SYSTEM: 'Sistema',
};

export const TRIGGER_WHO: Record<WorkflowTrigger, string> = {
    MANUAL: 'Una persona',
    CLIENT: 'El cliente, en el portal',
    SYSTEM: 'El sistema',
};

export const EDGE_COLOR = {
    MANUAL: '#71717a',
    CLIENT: '#0369a1',
    SYSTEM: '#71717a',
    ok: '#15803d',
    track: '#055114',
    blocked: '#b45309',
} as const;

export function permissionLabel(permission: string): string {
    const [resource, action] = permission.split(':');
    return `${RESOURCE_LABELS[resource] ?? resource}: ${(ACTION_LABELS[action] ?? action).toLowerCase()}`;
}

export function moduleLabel(module: string): string {
    return ORGANIZATION_MODULE_LABELS[module as OrganizationModuleCode] ?? module;
}

export function conditionSubject(condition: WorkflowCondition, catalog: WorkflowEditorCatalog): string {
    if (condition.check === MODULE_ENABLED_CHECK) return `el servicio ${moduleLabel(String(condition.params?.module))}`;
    return catalog.checks.find((check) => check.key === condition.check)?.label ?? condition.check;
}

export function conditionSentence(condition: WorkflowCondition, catalog: WorkflowEditorCatalog): string {
    const subject = conditionSubject(condition, catalog);
    if (condition.check === MODULE_ENABLED_CHECK) return `${subject} ${condition.negate ? 'está apagado' : 'está prendido'}`;
    return condition.negate ? `no: ${subject.toLowerCase()}` : subject;
}

export function isLockedExit(transition: WorkflowTransition, catalog: WorkflowEditorCatalog): boolean {
    if (transition.from === null || transition.trigger !== 'MANUAL') return true;
    return catalog.actions.find((action) => action.code === transition.action)?.dedicated ?? false;
}
