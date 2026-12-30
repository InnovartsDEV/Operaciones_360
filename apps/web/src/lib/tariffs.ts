import type { TariffStatus } from '@repo/shared';
import { TONE_BADGE_CLASS } from './tone-colors';

export const TARIFF_STATUS_LABEL: Record<TariffStatus, string> = {
    ACTIVA: 'Activa',
    INACTIVA: 'Inactiva',
    VENCIDA: 'Vencida',
};

export const TARIFF_STATUS_CLASS: Record<TariffStatus, string> = {
    ACTIVA: TONE_BADGE_CLASS.emerald,
    INACTIVA: TONE_BADGE_CLASS.zinc,
    VENCIDA: TONE_BADGE_CLASS.red,
};

export const tariffCurrency = new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
});

export const tarifasResiduoQueryKey = ['tarifas-residuo'] as const;
export const tarifasVehiculoQueryKey = ['tarifas-vehiculo'] as const;
export const clienteTarifasResiduoQueryKey = (clientId: string) =>
    ['client-tarifas-residuo', clientId] as const;
export const clienteTarifasVehiculoQueryKey = (clientId: string) =>
    ['client-tarifas-vehiculo', clientId] as const;

export type TarifasPage<T> = { items: T[]; total: number };
