import type { TariffStatus } from '@repo/shared';

export const TARIFF_STATUS_LABEL: Record<TariffStatus, string> = {
    ACTIVA: 'Activa',
    INACTIVA: 'Inactiva',
    VENCIDA: 'Vencida',
};

export const TARIFF_STATUS_VARIANT: Record<TariffStatus, 'default' | 'outline' | 'destructive'> = {
    ACTIVA: 'default',
    INACTIVA: 'outline',
    VENCIDA: 'destructive',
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
