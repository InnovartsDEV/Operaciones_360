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
