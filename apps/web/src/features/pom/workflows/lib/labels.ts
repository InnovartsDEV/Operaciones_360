import type { OrderStageTone, WorkflowStateCategory, WorkflowTrigger } from '@repo/shared';

export const CATEGORY_LABEL: Record<WorkflowStateCategory, string> = {
    OPEN: 'Abierta',
    BLOCKED: 'Bloqueo',
    QUOTING: 'Cotización',
    QUOTED: 'Cotizada',
    SCHEDULED: 'Programada',
    IN_PROGRESS: 'En curso',
    COMPLETED: 'Completada',
    CANCELLED: 'Cancelada',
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

export const EDGE_COLOR = {
    MANUAL: '#71717a',
    CLIENT: '#0369a1',
    SYSTEM: '#71717a',
    ok: '#15803d',
    track: '#055114',
    blocked: '#b45309',
} as const;
