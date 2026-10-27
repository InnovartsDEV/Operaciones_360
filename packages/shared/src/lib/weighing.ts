import type { WeighingTripService } from '../entities/disposal-trip';

export type WeighingEntryDraft = {
    scheduledServiceId: string;
    wasteTypeId: string;
    wasteTypeLocked: boolean;
    generatorName: string;
    generatorDocument: string;
    originId: string;
    treatmentId: string;
    manifestNumber: string;
    hazardous: boolean;
    declaredKg: string;
};

export type WeighingEntryDraftField = 'wasteTypeId' | 'generatorName' | 'originId' | 'treatmentId' | 'manifestNumber';

export const HAZARDOUS_MANIFEST_MESSAGE = 'Este residuo es peligroso (RESPEL) — el número de manifiesto es obligatorio';

export const REQUIRED_FIELDS_MESSAGE = 'Completa los campos obligatorios antes de continuar';

export function roundWeight(value: number): number {
    return Math.round(value * 100) / 100;
}

export function parseWeightInput(raw: string): number | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const normalized = trimmed.replace(/\./g, '').replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
    const value = Number(normalized);
    return Number.isFinite(value) ? roundWeight(value) : null;
}

export function formatWeightInput(raw: string): string {
    const cleaned = raw.replace(/[^\d.,]/g, '');
    if (!cleaned) return '';
    const lastComma = cleaned.lastIndexOf(',');
    const hasComma = lastComma >= 0;
    const integerDigits = (hasComma ? cleaned.slice(0, lastComma) : cleaned).replace(/\./g, '');
    const decimalDigits = (hasComma ? cleaned.slice(lastComma + 1) : '').replace(/\D/g, '').slice(0, 2);
    if (!integerDigits && !decimalDigits) return '';
    const grouped = integerDigits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    if (decimalDigits) return `${grouped || '0'},${decimalDigits}`;
    if (hasComma) return `${grouped || '0'},`;
    return grouped;
}

export function computeTripNetWeight(entryWeight: number, exitWeight: number): number {
    return roundWeight(entryWeight - exitWeight);
}

export function weightInputError(weight: number | null, maxCapacity: number | null = null): string | null {
    if (weight === null) return 'Ingresa el peso en kilogramos.';
    if (weight <= 0) return 'El peso debe ser mayor a cero.';
    if (maxCapacity !== null && weight > maxCapacity) {
        return `El peso supera la capacidad máxima de la báscula (${maxCapacity} kg).`;
    }
    return null;
}

export function isExitBeforeEntry(entryAt: string | Date | null, exitAt: string | Date | null): boolean {
    if (!entryAt || !exitAt) return false;
    return new Date(exitAt).getTime() < new Date(entryAt).getTime();
}

export function exitWeightError(
    entryWeight: number | null,
    exitWeight: number | null,
    maxCapacity: number | null = null,
): string | null {
    const base = weightInputError(exitWeight, maxCapacity);
    if (base) return base;
    if (entryWeight !== null && exitWeight !== null && computeTripNetWeight(entryWeight, exitWeight) < 0) {
        return 'El peso vacío no puede ser mayor al peso lleno.';
    }
    return null;
}

export function buildWeighingEntryDrafts(services: WeighingTripService[]): WeighingEntryDraft[] {
    return services.flatMap((service): WeighingEntryDraft[] => {
        const base = {
            scheduledServiceId: service.id,
            generatorName: service.clientName ?? '',
            generatorDocument: service.clientDocumentNumber ?? '',
            originId: '',
            manifestNumber: service.manifestNumber ?? '',
            declaredKg: '',
        };
        const seen = new Set<string>();
        const discharges = service.discharges.filter((discharge) => {
            if (seen.has(discharge.wasteTypeId)) return false;
            seen.add(discharge.wasteTypeId);
            return true;
        });
        if (discharges.length === 0) {
            return [{ ...base, wasteTypeId: '', wasteTypeLocked: false, treatmentId: '', hazardous: false }];
        }
        return discharges.map((discharge) => ({
            ...base,
            wasteTypeId: discharge.wasteTypeId,
            wasteTypeLocked: true,
            hazardous: discharge.hazardous,
            treatmentId: discharge.suggestedTreatments.length === 1 ? discharge.suggestedTreatments[0]!.id : '',
        }));
    });
}

export function missingEntryDraftField(draft: WeighingEntryDraft): WeighingEntryDraftField | null {
    if (!draft.wasteTypeId) return 'wasteTypeId';
    if (!draft.generatorName.trim()) return 'generatorName';
    if (!draft.originId) return 'originId';
    if (!draft.treatmentId) return 'treatmentId';
    if (draft.hazardous && !draft.manifestNumber.trim()) return 'manifestNumber';
    return null;
}
