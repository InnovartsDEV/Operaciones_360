import type { ScheduledServiceStatus } from './fixed-route';
import type { CodeNameRef } from './treatment';

export const DISPOSAL_TRIP_STATUSES = ['PENDIENTE_INGRESO', 'EN_PLANTA', 'FINALIZADO'] as const;
export type DisposalTripStatus = (typeof DISPOSAL_TRIP_STATUSES)[number];

export const DISPOSAL_TRIP_OPEN_STATUSES: readonly DisposalTripStatus[] = ['PENDIENTE_INGRESO', 'EN_PLANTA'];

export const DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE = 'ORIGEN_RESIDUO';

export function normalizePlate(plate: string): string {
    return plate.replace(/[\s-]+/g, '').toUpperCase();
}

export type DisposalTripEntry = {
    id: string;
    tripId: string;
    scheduledServiceId: string;
    clientId: string | null;
    clientName: string | null;
    generatorName: string;
    generatorDocument: string | null;
    wasteTypeId: string;
    originId: string;
    treatmentId: string;
    disposalSite: CodeNameRef | null;
    manifestNumber: string | null;
    createdAt: string;
};

export const HAZARDOUS_PARAMETER_ATTRIBUTE = 'peligroso';
export const RESPEL_CODE_PARAMETER_ATTRIBUTE = 'codigo_respel';
export const ORDINARY_PARAMETER_ATTRIBUTE = 'ordinario';

export function isHazardousWasteType(attributes: unknown): boolean {
    if (!attributes || typeof attributes !== 'object') return false;
    const record = attributes as Record<string, unknown>;
    if (record[HAZARDOUS_PARAMETER_ATTRIBUTE] === true) return true;
    const code = record[RESPEL_CODE_PARAMETER_ATTRIBUTE];
    return typeof code === 'string' && code.trim().length > 0;
}

export function isOrdinaryWasteType(attributes: unknown): boolean {
    if (!attributes || typeof attributes !== 'object') return false;
    return (attributes as Record<string, unknown>)[ORDINARY_PARAMETER_ATTRIBUTE] === true;
}

export type DisposalTrip = {
    id: string;
    organizationId: string;
    vehicleId: string;
    plate: string;
    driverId: string | null;
    disposalSites: CodeNameRef[];
    serviceDate: string;
    tripNumber: number;
    ticketNumber: number | null;
    status: DisposalTripStatus;
    entryScaleId: string | null;
    entryWeight: number | null;
    entryAt: string | null;
    entryByMemberId: string | null;
    exitScaleId: string | null;
    exitWeight: number | null;
    exitAt: string | null;
    exitByMemberId: string | null;
    netWeight: number | null;
    observations: string | null;
    servedRequestsCount: number;
    dateReviewNeeded: boolean;
    createdAt: string;
    updatedAt: string;
    entries: DisposalTripEntry[];
};

export type WeighingCatalogItem = {
    id: string;
    name: string;
};

export type WeighingSuggestedTreatment = {
    id: string;
    name: string;
    disposalSite: CodeNameRef | null;
};

export type WeighingServiceDischarge = {
    wasteTypeId: string;
    wasteTypeName: string | null;
    hazardous: boolean;
    quantity: number;
    measurementUnitId: string | null;
    measurementUnitName: string | null;
    suggestedTreatments: WeighingSuggestedTreatment[];
};

export type WeighingWasteTypeOption = {
    id: string;
    code: string;
    name: string;
    hazardous: boolean;
    ordinary: boolean;
    treatments: WeighingSuggestedTreatment[];
};

export type WeighingTripService = {
    id: string;
    serviceNumber: string | null;
    label: string | null;
    status: ScheduledServiceStatus;
    pickupTime: string | null;
    completedAt: string | null;
    driverId: string | null;
    driverName: string | null;
    clientId: string | null;
    clientName: string | null;
    clientDocumentNumber: string | null;
    manifestNumber: string | null;
    discharges: WeighingServiceDischarge[];
    allowedWasteTypes: WeighingWasteTypeOption[] | null;
};

export type WeighingVehicle = {
    id: string;
    plate: string;
    name: string | null;
    requiresWeighing: boolean;
};

export type WeighingTripDetail = {
    trip: DisposalTrip;
    vehicle: WeighingVehicle;
    services: WeighingTripService[];
    origins: WeighingCatalogItem[];
};

export type ScaleReading = {
    weight: number;
    readAt: string;
};
