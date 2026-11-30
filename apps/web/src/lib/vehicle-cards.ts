import { vehicleLabel } from '@repo/shared';
import { normalizePlate } from '@repo/shared';
import type { Vehicle, VehicleDocumentStatus } from '@repo/shared';
import { summarizeVehicleDocuments } from './vehicle-documents';

export type VehicleSortKey = 'plate-asc' | 'plate-desc' | 'type' | 'status' | 'documents';

export const DEFAULT_VEHICLE_SORT: VehicleSortKey = 'plate-asc';

export const VEHICLE_SORT_OPTIONS: readonly { value: VehicleSortKey; label: string }[] = [
    { value: 'plate-asc', label: 'Placa (A–Z)' },
    { value: 'plate-desc', label: 'Placa (Z–A)' },
    { value: 'type', label: 'Tipo' },
    { value: 'status', label: 'Estado' },
    { value: 'documents', label: 'Documentos' },
];

export const VEHICLE_PAGE_SIZES = [50, 100, 200, 300, 500] as const;

export const DEFAULT_VEHICLE_PAGE_SIZE = 50;

export const NO_VEHICLE_TYPE = '__none__';

const DOCUMENT_RANK: Record<VehicleDocumentStatus, number> = {
    VENCIDO: 0,
    POR_VENCER: 1,
    VIGENTE: 2,
    SIN_DOCUMENTO: 3,
};

type SortEntry = { vehicle: Vehicle; plate: string; type: string; rank: number };

function comparePlate(a: string, b: string) {
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
}

export function sortVehicles(
    vehicles: readonly Vehicle[],
    sortKey: VehicleSortKey,
    vehicleTypeName: (id: string | null | undefined) => string,
): Vehicle[] {
    const needsType = sortKey === 'type';
    const needsDocuments = sortKey === 'documents';
    const entries: SortEntry[] = vehicles.map((vehicle) => ({
        vehicle,
        plate: normalizePlate(vehicleLabel(vehicle)),
        type: needsType && vehicle.vehicleTypeId ? vehicleTypeName(vehicle.vehicleTypeId).toLowerCase() : '',
        rank: needsDocuments ? DOCUMENT_RANK[summarizeVehicleDocuments(vehicle.documents).status] : 0,
    }));

    entries.sort((a, b) => {
        let result = 0;
        if (sortKey === 'plate-desc') {
            result = comparePlate(b.plate, a.plate);
        } else if (sortKey === 'type') {
            const aMissing = !a.vehicle.vehicleTypeId;
            const bMissing = !b.vehicle.vehicleTypeId;
            if (aMissing !== bMissing) return aMissing ? 1 : -1;
            result = a.type.localeCompare(b.type, 'es');
        } else if (sortKey === 'status') {
            result = Number(b.vehicle.isActive) - Number(a.vehicle.isActive);
        } else if (sortKey === 'documents') {
            result = a.rank - b.rank;
        }
        return result !== 0 ? result : comparePlate(a.plate, b.plate);
    });

    return entries.map((entry) => entry.vehicle);
}

export function countVehiclesByType(vehicles: readonly Vehicle[]): Map<string, number> {
    const counts = new Map<string, number>();
    for (const vehicle of vehicles) {
        const key = vehicle.vehicleTypeId ?? NO_VEHICLE_TYPE;
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
}

export type VehiclePage<T> = {
    items: T[];
    pageIndex: number;
    pageCount: number;
    from: number;
    to: number;
    total: number;
};

export function paginate<T>(items: readonly T[], pageIndex: number, pageSize: number): VehiclePage<T> {
    const total = items.length;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const safeIndex = Math.min(Math.max(0, pageIndex), pageCount - 1);
    const start = safeIndex * pageSize;
    const slice = items.slice(start, start + pageSize);
    return {
        items: slice,
        pageIndex: safeIndex,
        pageCount,
        from: total === 0 ? 0 : start + 1,
        to: total === 0 ? 0 : start + slice.length,
        total,
    };
}
