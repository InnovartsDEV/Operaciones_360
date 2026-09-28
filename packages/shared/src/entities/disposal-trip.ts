import type { ScheduledServiceStatus } from './fixed-route';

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
    createdAt: string;
};

export type DisposalTrip = {
    id: string;
    organizationId: string;
    vehicleId: string;
    plate: string;
    driverId: string | null;
    disposalSiteId: string | null;
    serviceDate: string;
    tripNumber: number;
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
    createdAt: string;
    updatedAt: string;
    entries: DisposalTripEntry[];
};

export type WeighingCatalogItem = {
    id: string;
    name: string;
};

export type WeighingServiceDischarge = {
    wasteTypeId: string;
    wasteTypeName: string | null;
    quantity: number;
    measurementUnitId: string | null;
    measurementUnitName: string | null;
    suggestedTreatments: WeighingCatalogItem[];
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
};

export type WeighingVehicle = {
    id: string;
    plate: string;
    name: string | null;
};

export type WeighingTripDetail = {
    trip: DisposalTrip;
    vehicle: WeighingVehicle;
    services: WeighingTripService[];
    origins: WeighingCatalogItem[];
};

export type WeighingPlateLookup =
    | { kind: 'TRIP'; detail: WeighingTripDetail }
    | { kind: 'MULTIPLE_VEHICLES'; vehicles: WeighingVehicle[] };
