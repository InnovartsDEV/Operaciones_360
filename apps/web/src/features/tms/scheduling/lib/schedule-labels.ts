import type { ScheduledService, ScheduleServiceRow } from '@repo/shared';
import { FLAT_BADGE_CLASS } from '@/lib/tone-colors';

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
    PROGRAMADO: FLAT_BADGE_CLASS.neutral,
    CONFIRMADO: FLAT_BADGE_CLASS.primary,
    EN_RUTA: FLAT_BADGE_CLASS.info,
    RECOLECTANDO: FLAT_BADGE_CLASS.warning,
    PENDIENTE_INGRESO: FLAT_BADGE_CLASS.violet,
    EJECUTADO: FLAT_BADGE_CLASS.success,
    CANCELADO: FLAT_BADGE_CLASS.danger,
};

export const PRIORITY_LABEL: Record<ScheduledService['priority'], string> = {
    BAJA: 'Baja',
    MEDIA: 'Media',
    ALTA: 'Alta',
    URGENTE: 'Urgente',
};

export const PRIORITY_BADGE_CLASS: Record<ScheduledService['priority'], string> = {
    BAJA: FLAT_BADGE_CLASS.neutral,
    MEDIA: FLAT_BADGE_CLASS.secondary,
    ALTA: FLAT_BADGE_CLASS.orange,
    URGENTE: FLAT_BADGE_CLASS.red,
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
