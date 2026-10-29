import type { Client, ContractVehicle, QuoteContract, WasteRequest } from '@repo/shared';
import { todayInBogota } from './date-only';

export const DEFAULT_CONTRACT_MONTHS = 12;

export type ContractVehicleDraft = {
    plate: string;
    vehicleType: string;
    driver: string;
    driverDocument: string;
    arl: string;
};

export type ContractEdits = {
    legalRepresentative?: string;
    legalRepresentativeDocument?: string;
    legalRepresentativeDocumentPlace?: string;
    durationMonths?: number | null;
    startDate?: string;
    endDate?: string;
    vehicles?: ContractVehicleDraft[];
};

export type ContractFormValues = {
    legalRepresentative: string;
    legalRepresentativeDocument: string;
    legalRepresentativeDocumentPlace: string;
    durationMonths: number | null;
    startDate: string;
    endDate: string;
    vehicles: ContractVehicleDraft[];
};

export const emptyVehicleDraft: ContractVehicleDraft = {
    plate: '',
    vehicleType: '',
    driver: '',
    driverDocument: '',
    arl: '',
};

export function addMonthsToDateOnly(date: string, months: number): string {
    const [year, month, day] = date.split('-').map(Number);
    const target = new Date(Date.UTC(year, month - 1 + months, 1));
    const lastDay = new Date(
        Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
    ).getUTCDate();
    target.setUTCDate(Math.min(day, lastDay));
    return target.toISOString().slice(0, 10);
}

const toDraft = (vehicle: ContractVehicle): ContractVehicleDraft => ({
    plate: vehicle.plate,
    vehicleType: vehicle.vehicleType ?? '',
    driver: vehicle.driver,
    driverDocument: vehicle.driverDocument ?? '',
    arl: vehicle.arl ?? '',
});

function resolveVehicles(
    wasteRequest: WasteRequest,
    edits: ContractEdits,
): ContractVehicleDraft[] {
    const delivery = wasteRequest.deliveryVehicles ?? [];
    if (wasteRequest.requiresTransport || delivery.length === 0) {
        return edits.vehicles ?? (wasteRequest.contractVehicles ?? []).map(toDraft);
    }
    const saved = new Map((wasteRequest.contractVehicles ?? []).map((v) => [v.plate, toDraft(v)]));
    return delivery.map((vehicle, index) => {
        const base = edits.vehicles?.[index] ?? saved.get(vehicle.plate) ?? emptyVehicleDraft;
        return { ...base, plate: vehicle.plate, vehicleType: vehicle.vehicleTypeName ?? '' };
    });
}

export function resolveContractValues(
    wasteRequest: WasteRequest,
    client: Client | undefined,
    edits: ContractEdits,
): ContractFormValues {
    const durationMonths =
        edits.durationMonths !== undefined
            ? edits.durationMonths
            : (wasteRequest.contractDurationMonths ?? DEFAULT_CONTRACT_MONTHS);
    const startDate =
        edits.startDate ?? wasteRequest.contractStartDate?.slice(0, 10) ?? todayInBogota();
    const endDate =
        edits.endDate ??
        (edits.durationMonths === undefined && wasteRequest.contractEndDate
            ? wasteRequest.contractEndDate.slice(0, 10)
            : addMonthsToDateOnly(startDate, durationMonths ?? DEFAULT_CONTRACT_MONTHS));
    return {
        legalRepresentative: edits.legalRepresentative ?? client?.legalRepresentative ?? '',
        legalRepresentativeDocument:
            edits.legalRepresentativeDocument ?? client?.legalRepresentativeDocument ?? '',
        legalRepresentativeDocumentPlace:
            edits.legalRepresentativeDocumentPlace ??
            client?.legalRepresentativeDocumentPlace ??
            '',
        durationMonths,
        startDate,
        endDate,
        vehicles: resolveVehicles(wasteRequest, edits),
    };
}

const isBlankVehicle = (vehicle: ContractVehicleDraft) =>
    Object.values(vehicle).every((field) => !field.trim());

export function hasIncompleteVehicle(vehicles: ContractVehicleDraft[]): boolean {
    return vehicles.some(
        (vehicle) => !isBlankVehicle(vehicle) && (!vehicle.plate.trim() || !vehicle.driver.trim()),
    );
}

export function toQuoteContract(values: ContractFormValues): QuoteContract | null {
    const legalRepresentative = values.legalRepresentative.trim();
    const legalRepresentativeDocument = values.legalRepresentativeDocument.trim();
    const legalRepresentativeDocumentPlace = values.legalRepresentativeDocumentPlace.trim();
    if (
        !legalRepresentative ||
        !legalRepresentativeDocument ||
        !legalRepresentativeDocumentPlace ||
        !values.durationMonths ||
        values.durationMonths < 1 ||
        !values.startDate ||
        !values.endDate ||
        values.endDate < values.startDate ||
        hasIncompleteVehicle(values.vehicles)
    ) {
        return null;
    }
    const vehicles: ContractVehicle[] = values.vehicles
        .filter((vehicle) => !isBlankVehicle(vehicle))
        .map((vehicle) => ({
            plate: vehicle.plate.trim(),
            driver: vehicle.driver.trim(),
            ...(vehicle.vehicleType.trim() ? { vehicleType: vehicle.vehicleType.trim() } : {}),
            ...(vehicle.driverDocument.trim()
                ? { driverDocument: vehicle.driverDocument.trim() }
                : {}),
            ...(vehicle.arl.trim() ? { arl: vehicle.arl.trim() } : {}),
        }));
    return {
        legalRepresentative,
        legalRepresentativeDocument,
        legalRepresentativeDocumentPlace,
        durationMonths: values.durationMonths,
        startDate: values.startDate,
        endDate: values.endDate,
        ...(vehicles.length > 0 ? { vehicles } : {}),
    };
}
