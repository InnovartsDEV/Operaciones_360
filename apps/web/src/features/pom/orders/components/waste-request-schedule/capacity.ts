import type { VehicleAvailabilitySummary } from '@repo/shared';

const numberFormatter = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });

export function formatLoad(value: number, unit: string | null): string {
    return unit ? `${numberFormatter.format(value)} ${unit}` : numberFormatter.format(value);
}

export type CapacityTone = 'ok' | 'danger' | 'muted';

export function capacityHint(summary: VehicleAvailabilitySummary): { text: string; tone: CapacityTone } {
    if (summary.maxCapacity === null) return { text: 'Capacidad no configurada', tone: 'muted' };
    if (!summary.hasCapacity) return { text: 'Sin cupo', tone: 'danger' };
    if (summary.servicesCount === 0) {
        return { text: `Libre · ${formatLoad(summary.maxCapacity, summary.maxCapacityUnit)}`, tone: 'ok' };
    }
    return {
        text: `Quedan ${formatLoad(summary.remainingCapacity ?? 0, summary.maxCapacityUnit)}`,
        tone: 'ok',
    };
}

export function servicesCountLabel(count: number): string {
    if (count === 0) return 'Sin servicios';
    return count === 1 ? '1 servicio' : `${count} servicios`;
}
