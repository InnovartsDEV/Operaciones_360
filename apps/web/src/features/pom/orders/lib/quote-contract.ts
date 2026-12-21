import type { Client, ContractVehicle, QuoteContract, WasteRequest } from '@repo/shared';
import { todayInBogota } from '../../../../lib/date-only';

export const MAX_CONTRACT_MONTHS = 120;

export type ContractVehicleDraft = {
    plate: string;
    nombres: string;
    apellidos: string;
    identificacion: string;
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
    nombres: '',
    apellidos: '',
    identificacion: '',
    vehicleType: '',
    driver: '',
    driverDocument: '',
    arl: '',
};

export function splitDriverName(fullName: string): { nombres: string; apellidos: string } {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return { nombres: '', apellidos: '' };
    if (parts.length === 1) return { nombres: parts[0], apellidos: '' };
    if (parts.length === 2) return { nombres: parts[0], apellidos: parts[1] };
    if (parts.length === 3) return { nombres: parts[0], apellidos: parts.slice(1).join(' ') };
    return {
        nombres: parts.slice(0, -2).join(' '),
        apellidos: parts.slice(-2).join(' '),
    };
}

export function contractYearEndDate(): string {
    return `${todayInBogota().slice(0, 4)}-12-31`;
}

export function addMonthsToDateOnly(date: string, months: number): string {
    const [year, month, day] = date.split('-').map(Number);
    const target = new Date(Date.UTC(year, month - 1 + months, 1));
    const lastDay = new Date(
        Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
    ).getUTCDate();
    target.setUTCDate(Math.min(day, lastDay));
    return target.toISOString().slice(0, 10);
}

export function contractMonthsBetween(startDate: string, endDate: string): number | null {
    if (!startDate || !endDate || endDate < startDate) return null;
    const [startYear, startMonth, startDay] = startDate.split('-').map(Number);
    const [endYear, endMonth, endDay] = endDate.split('-').map(Number);
    const fullMonths =
        (endYear - startYear) * 12 + (endMonth - startMonth) - (endDay < startDay ? 1 : 0);
    const remainder = addMonthsToDateOnly(startDate, fullMonths) < endDate ? 1 : 0;
    return Math.max(1, fullMonths + remainder);
}

const legacyName = (vehicle: ContractVehicle) =>
    [vehicle.nombres, vehicle.apellidos].filter(Boolean).join(' ').trim();

const toDraft = (vehicle: ContractVehicle, unifiedContract: boolean): ContractVehicleDraft => {
    if (unifiedContract) {
        if (vehicle.nombres || vehicle.apellidos || vehicle.identificacion) {
            return {
                ...emptyVehicleDraft,
                plate: vehicle.plate,
                nombres: vehicle.nombres ?? '',
                apellidos: vehicle.apellidos ?? '',
                identificacion: vehicle.identificacion ?? '',
            };
        }
        const { nombres, apellidos } = splitDriverName(vehicle.driver ?? '');
        return {
            ...emptyVehicleDraft,
            plate: vehicle.plate,
            nombres,
            apellidos,
            identificacion: vehicle.driverDocument ?? '',
        };
    }
    return {
        ...emptyVehicleDraft,
        plate: vehicle.plate,
        vehicleType: vehicle.vehicleType ?? '',
        driver: vehicle.driver ?? legacyName(vehicle),
        driverDocument: vehicle.driverDocument ?? vehicle.identificacion ?? '',
        arl: vehicle.arl ?? '',
    };
};

function resolveVehicles(
    wasteRequest: WasteRequest,
    edits: ContractEdits,
    unifiedContract: boolean,
): ContractVehicleDraft[] {
    const delivery = wasteRequest.deliveryVehicles ?? [];
    if (wasteRequest.requiresTransport || delivery.length === 0) {
        return (
            edits.vehicles ??
            (wasteRequest.contractVehicles ?? []).map((v) => toDraft(v, unifiedContract))
        );
    }
    const saved = new Map(
        (wasteRequest.contractVehicles ?? []).map((v) => [
            v.plate,
            toDraft(v, unifiedContract),
        ]),
    );
    return delivery.map((vehicle, index) => {
        const base = edits.vehicles?.[index] ?? saved.get(vehicle.plate) ?? emptyVehicleDraft;
        return {
            ...base,
            plate: vehicle.plate,
            ...(unifiedContract ? {} : { vehicleType: vehicle.vehicleTypeName ?? '' }),
        };
    });
}

export function resolveContractValues(
    wasteRequest: WasteRequest,
    client: Client | undefined,
    edits: ContractEdits,
    unifiedContract = false,
): ContractFormValues {
    const startDate =
        edits.startDate ?? wasteRequest.contractStartDate?.slice(0, 10) ?? todayInBogota();
    const endDate =
        edits.endDate ?? wasteRequest.contractEndDate?.slice(0, 10) ?? contractYearEndDate();
    const durationMonths =
        edits.durationMonths !== undefined
            ? edits.durationMonths
            : contractMonthsBetween(startDate, endDate);
    return {
        legalRepresentative:
            edits.legalRepresentative ??
            wasteRequest.legalRepresentative ??
            client?.legalRepresentative ??
            '',
        legalRepresentativeDocument:
            edits.legalRepresentativeDocument ??
            wasteRequest.legalRepresentativeDocument ??
            client?.legalRepresentativeDocument ??
            '',
        legalRepresentativeDocumentPlace:
            edits.legalRepresentativeDocumentPlace ??
            wasteRequest.legalRepresentativeDocumentPlace ??
            client?.legalRepresentativeDocumentPlace ??
            '',
        durationMonths,
        startDate,
        endDate,
        vehicles: resolveVehicles(wasteRequest, edits, unifiedContract),
    };
}

const isBlankVehicle = (vehicle: ContractVehicleDraft) =>
    Object.values(vehicle).every((field) => !field.trim());

export function hasIncompleteVehicle(
    vehicles: ContractVehicleDraft[],
    unifiedContract = false,
): boolean {
    return vehicles.some((vehicle) => {
        if (isBlankVehicle(vehicle)) return false;
        if (unifiedContract) {
            return (
                !vehicle.plate.trim() ||
                !vehicle.nombres.trim() ||
                !vehicle.apellidos.trim() ||
                !vehicle.identificacion.trim()
            );
        }
        return !vehicle.plate.trim() || !vehicle.driver.trim();
    });
}

export function contractDateError(values: ContractFormValues): string | null {
    if (values.startDate && values.endDate && values.endDate < values.startDate) {
        return 'La fecha de terminación no puede ser anterior a la de inicio.';
    }
    return null;
}

export function contractDurationError(values: ContractFormValues): string | null {
    if (values.durationMonths !== null && values.durationMonths > MAX_CONTRACT_MONTHS) {
        return `La duración no puede superar ${MAX_CONTRACT_MONTHS} meses.`;
    }
    if (values.durationMonths !== null && values.durationMonths < 1) {
        return 'La duración debe ser de al menos 1 mes.';
    }
    return null;
}

export function toQuoteContract(
    values: ContractFormValues,
    unifiedContract = false,
): QuoteContract | null {
    const legalRepresentative = values.legalRepresentative.trim();
    const legalRepresentativeDocument = values.legalRepresentativeDocument.trim();
    const legalRepresentativeDocumentPlace = values.legalRepresentativeDocumentPlace.trim();
    if (
        !legalRepresentative ||
        !legalRepresentativeDocument ||
        !legalRepresentativeDocumentPlace ||
        !values.durationMonths ||
        values.durationMonths < 1 ||
        values.durationMonths > MAX_CONTRACT_MONTHS ||
        !values.startDate ||
        !values.endDate ||
        values.endDate < values.startDate ||
        hasIncompleteVehicle(values.vehicles, unifiedContract)
    ) {
        return null;
    }
    const filledVehicles = values.vehicles.filter((vehicle) => !isBlankVehicle(vehicle));
    const vehicles: ContractVehicle[] = unifiedContract
        ? filledVehicles.map((vehicle) => ({
              plate: vehicle.plate.trim(),
              nombres: vehicle.nombres.trim(),
              apellidos: vehicle.apellidos.trim(),
              identificacion: vehicle.identificacion.trim(),
          }))
        : filledVehicles.map((vehicle) => ({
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
