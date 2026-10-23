import type { ClientDeliveryReference } from '@repo/shared';

export type DeliveryWasteLine = {
    wasteTypeId: string;
    selected: boolean;
    quantity: string;
    measurementUnitId: string;
};

export function buildWasteLines(reference: ClientDeliveryReference | undefined): DeliveryWasteLine[] {
    return (reference?.wastes ?? []).map((waste) => ({
        wasteTypeId: waste.wasteTypeId,
        selected: true,
        quantity: '',
        measurementUnitId: waste.measurementUnitId,
    }));
}

export function wastesPayload(lines: DeliveryWasteLine[]) {
    return lines
        .filter((line) => line.selected)
        .map((line) => ({
            wasteTypeId: line.wasteTypeId,
            quantity: Number(line.quantity.replace(',', '.')),
            measurementUnitId: line.measurementUnitId,
        }));
}

export function bogotaTodayIso(): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Bogota',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

export function firstIssues(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
    const errors: Record<string, string> = {};
    for (const issue of issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errors[key]) errors[key] = issue.message;
    }
    return errors;
}
