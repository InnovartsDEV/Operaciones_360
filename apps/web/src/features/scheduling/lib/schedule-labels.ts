import type { ScheduledService, ScheduleServiceRow } from '@repo/shared';

export function scheduleServiceTitle(service: ScheduleServiceRow): string {
    return service.clientName ?? service.label ?? `Servicio ${service.serviceNumber ?? service.id.slice(0, 8)}`;
}

export const STATUS_LABEL: Record<ScheduledService['status'], string> = {
    PROGRAMADO: 'Programado',
    CONFIRMADO: 'Confirmado',
    EN_RUTA: 'En ruta',
    RECOLECTANDO: 'Recolectando',
    PENDIENTE_INGRESO: 'Pendiente de ingreso',
    EJECUTADO: 'Ejecutado',
    CANCELADO: 'Cancelado',
};

export const STATUS_BADGE_CLASS: Record<ScheduledService['status'], string> = {
    PROGRAMADO: 'bg-muted text-muted-foreground',
    CONFIRMADO: 'bg-primary/10 text-primary',
    EN_RUTA: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
    RECOLECTANDO: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
    PENDIENTE_INGRESO: 'bg-violet-500/10 text-violet-700 dark:text-violet-400',
    EJECUTADO: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    CANCELADO: 'bg-destructive/10 text-destructive',
};

export const PRIORITY_LABEL: Record<ScheduledService['priority'], string> = {
    BAJA: 'Baja',
    MEDIA: 'Media',
    ALTA: 'Alta',
    URGENTE: 'Urgente',
};

export const PRIORITY_BADGE_CLASS: Record<ScheduledService['priority'], string> = {
    BAJA: 'bg-muted text-muted-foreground',
    MEDIA: 'bg-secondary text-secondary-foreground',
    ALTA: 'bg-orange-500/10 text-orange-700 dark:text-orange-400',
    URGENTE: 'bg-red-500/10 text-red-700 dark:text-red-400',
};

export const EXECUTION_RESULT_LABEL: Record<NonNullable<ScheduledService['result']>['executionResult'], string> = {
    EJECUTADO: 'Ejecutado',
    PARCIAL: 'Ejecutado parcialmente',
    NO_EJECUTADO: 'No ejecutado',
};

export const SOURCE_LABEL: Record<ScheduledService['sourceType'], string> = {
    FIXED_ROUTE: 'Ruta fija',
    AD_HOC: 'Puntual',
};

export const STATUS_OPTIONS = Object.entries(STATUS_LABEL).map(([value, label]) => ({
    value: value as ScheduledService['status'],
    label,
}));

export const PRIORITY_OPTIONS = Object.entries(PRIORITY_LABEL).map(([value, label]) => ({
    value: value as ScheduledService['priority'],
    label,
}));
