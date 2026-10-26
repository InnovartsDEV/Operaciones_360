export const MEASUREMENT_UNIT_FACTOR_ATTRIBUTE = 'factor_conversion';

export type StandardMeasurementUnit = {
    code: string;
    name: string;
    factor: number;
};

export const STANDARD_MEASUREMENT_UNITS: readonly StandardMeasurementUnit[] = [
    { code: 'KG', name: 'Kilogramos', factor: 1 },
    { code: 'TON', name: 'Toneladas', factor: 1000 },
    { code: 'G', name: 'Gramos', factor: 0.001 },
    { code: 'LB', name: 'Libras', factor: 0.45359237 },
];

export type MeasurementUnitLike = {
    id: string;
    attributes?: Record<string, unknown> | null;
};

export type QuantityLike = {
    quantity: number;
    measurementUnitId: string;
};

export class MeasurementUnitConversionError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'MeasurementUnitConversionError';
    }
}

export function unitFactor(unit: MeasurementUnitLike | null | undefined): number | null {
    const raw = unit?.attributes?.[MEASUREMENT_UNIT_FACTOR_ATTRIBUTE];
    const value = typeof raw === 'string' ? Number(raw) : raw;
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function convertQuantity(
    quantity: number,
    from: MeasurementUnitLike | null | undefined,
    to: MeasurementUnitLike | null | undefined,
): number {
    if (from && to && from.id === to.id) return quantity;
    const fromFactor = unitFactor(from);
    const toFactor = unitFactor(to);
    if (fromFactor === null || toFactor === null) {
        throw new MeasurementUnitConversionError(
            'La unidad de medida no tiene un factor de conversión válido.',
        );
    }
    return (quantity * fromFactor) / toFactor;
}

export type KgTotal = {
    kg: number | null;
    convertedCount: number;
    unconvertedCount: number;
};

export function sumToKg(
    items: readonly { quantity: number; measurementUnitId: string | null }[],
    unitsById: ReadonlyMap<string, MeasurementUnitLike>,
): KgTotal {
    let total = 0;
    let convertedCount = 0;
    let unconvertedCount = 0;
    for (const item of items) {
        const factor = item.measurementUnitId ? unitFactor(unitsById.get(item.measurementUnitId)) : null;
        if (factor === null || !Number.isFinite(item.quantity)) {
            unconvertedCount += 1;
            continue;
        }
        total += item.quantity * factor;
        convertedCount += 1;
    }
    return {
        kg: convertedCount > 0 ? Math.round(total * 100) / 100 : null,
        convertedCount,
        unconvertedCount,
    };
}

export function sumInUnit(
    items: readonly QuantityLike[],
    target: MeasurementUnitLike,
    unitsById: ReadonlyMap<string, MeasurementUnitLike>,
): number {
    const total = items.reduce((sum, item) => {
        const from = unitsById.get(item.measurementUnitId);
        return sum + convertQuantity(item.quantity, from, target);
    }, 0);
    return Math.round(total * 1e6) / 1e6;
}
