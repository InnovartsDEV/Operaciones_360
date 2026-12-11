import type { ScheduledServiceSource, ScheduledServiceStatus } from './fixed-route';
import type { CodeNameRef } from './treatment';
import type { KgTotal } from '../lib/measurement-units';
import type { PlateDeliveryWindow } from './delivery-window';

export const DISPOSAL_TRIP_STATUSES = ['PENDIENTE_INGRESO', 'EN_PLANTA', 'FINALIZADO'] as const;
export type DisposalTripStatus = (typeof DISPOSAL_TRIP_STATUSES)[number];

export const NET_WEIGHT_METHODS = ['ENTRADA_SALIDA', 'ENTRADA_TARA'] as const;
export type NetWeightMethod = (typeof NET_WEIGHT_METHODS)[number];

export const NET_WEIGHT_METHOD_LABEL: Record<NetWeightMethod, string> = {
    ENTRADA_SALIDA: 'Entrada – salida',
    ENTRADA_TARA: 'Entrada – tara del vehículo',
};

export const DISPOSAL_EXIT_NOT_REQUIRED_MESSAGE = 'Este vehículo no requiere pesaje de salida.';
export const DISPOSAL_ENTRY_BELOW_TARE_MESSAGE = 'El peso de entrada no puede ser menor a la tara del vehículo.';

export const DISPOSAL_OVER_CAPACITY_MESSAGE_PREFIX = 'El peso neto supera la capacidad del vehículo';

export function vehicleMaxLoadKg(pesoMaximoKg: number | null, toleranciaPositivaPct: number | null): number | null {
    if (pesoMaximoKg === null || !Number.isFinite(pesoMaximoKg) || pesoMaximoKg <= 0) return null;
    const tolerance = toleranciaPositivaPct !== null && toleranciaPositivaPct > 0 ? toleranciaPositivaPct : 0;
    return Math.round(pesoMaximoKg * (1 + tolerance / 100) * 100) / 100;
}

export function exceedsVehicleMaxLoad(netWeight: number | null, maxLoadKg: number | null): boolean {
    return netWeight !== null && maxLoadKg !== null && netWeight > maxLoadKg;
}

export function disposalOverCapacityMessage(netWeight: number, maxLoadKg: number): string {
    const format = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 });
    return `${DISPOSAL_OVER_CAPACITY_MESSAGE_PREFIX}: ${format.format(netWeight)} kg netos frente a ${format.format(maxLoadKg)} kg permitidos con tolerancia. Verifica el peso digitado; si es correcto, confirma para guardarlo.`;
}

export const DISPOSAL_UNLOAD_SOURCES = ['CONDUCTOR', 'BASCULA', 'SISTEMA'] as const;
export type DisposalUnloadSource = (typeof DISPOSAL_UNLOAD_SOURCES)[number];

export function tripRequiresUnloadConfirmation(siteFlags: readonly (boolean | null)[]): boolean {
    return siteFlags.length === 0 || siteFlags.some((flag) => flag !== false);
}

export const DISPOSAL_UNLOAD_PENDING_MESSAGE = 'El conductor aún no confirma la descarga en celda.';
export const DISPOSAL_UNLOAD_ALREADY_CONFIRMED_MESSAGE = 'La descarga de este viaje ya fue confirmada.';

export const DECLARED_KG_SOURCES = ['CONDUCTOR', 'CLIENTE', 'BASCULA'] as const;
export type DeclaredKgSource = (typeof DECLARED_KG_SOURCES)[number];

export const DECLARED_KG_SOURCE_LABEL: Record<DeclaredKgSource, string> = {
    CONDUCTOR: 'Conductor',
    CLIENTE: 'Cliente',
    BASCULA: 'Báscula',
};

export const DISPOSAL_TRIP_OPEN_STATUSES: readonly DisposalTripStatus[] = ['PENDIENTE_INGRESO', 'EN_PLANTA'];

export const DISPOSAL_TRIP_ORIGIN_PARAMETER_TYPE_CODE = 'ORIGEN_RESIDUO';

export function normalizePlate(plate: string): string {
    return plate.replace(/[\s-]+/g, '').toUpperCase();
}

export const PARK_ENTRY_TYPES = ['RUTA_FIJA', 'PUNTUAL', 'ENTREGA_CLIENTE'] as const;
export type ParkEntryType = (typeof PARK_ENTRY_TYPES)[number];

export const PARK_ENTRY_TYPE_LABEL: Record<ParkEntryType, string> = {
    RUTA_FIJA: 'Ruta fija',
    PUNTUAL: 'Puntual',
    ENTREGA_CLIENTE: 'Entrega del cliente',
};

export function parkEntryTypeOf(service: {
    sourceType: ScheduledServiceSource;
    isClientDelivery?: boolean | null;
}): ParkEntryType {
    if (service.isClientDelivery) return 'ENTREGA_CLIENTE';
    return service.sourceType === 'FIXED_ROUTE' ? 'RUTA_FIJA' : 'PUNTUAL';
}

export function sortParkEntryTypes(types: Iterable<ParkEntryType>): ParkEntryType[] {
    const present = new Set(types);
    return PARK_ENTRY_TYPES.filter((type) => present.has(type));
}

export type DisposalTripEntry = {
    id: string;
    tripId: string;
    scheduledServiceId: string;
    parkEntryType: ParkEntryType | null;
    clientId: string | null;
    clientName: string | null;
    generatorName: string;
    generatorDocument: string | null;
    wasteTypeId: string;
    originId: string | null;
    originAddress: string | null;
    treatmentId: string;
    disposalSite: CodeNameRef | null;
    manifestNumber: string | null;
    declaredKg: number | null;
    declaredKgSource: DeclaredKgSource | null;
    allocatedNetWeight: number | null;
    createdAt: string;
};

export type DisposalTrip = {
    id: string;
    organizationId: string;
    vehicleId: string;
    plate: string;
    driverId: string | null;
    driverName: string | null;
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
    tareWeight: number | null;
    netWeightMethod: NetWeightMethod | null;
    unloadedAt: string | null;
    unloadedSource: DisposalUnloadSource | null;
    unloadConfirmationRequired: boolean;
    observations: string | null;
    servedRequestsCount: number;
    dateReviewNeeded: boolean;
    createdAt: string;
    updatedAt: string;
    parkEntryTypes: ParkEntryType[];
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

export type WeighingDeclaredKgSuggestion = {
    wasteTypeId: string;
    kg: number;
    source: DeclaredKgSource;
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
    clientAddress: string | null;
    requestGeneratorIds: string[];
    manifestNumber: string | null;
    discharges: WeighingServiceDischarge[];
    allowedWasteTypes: WeighingWasteTypeOption[] | null;
    declaredKgSuggestions: WeighingDeclaredKgSuggestion[];
    outsideWindow: boolean;
};

export type PlateLookupVehicle = {
    id: string;
    plate: string;
    name: string | null;
    vehicleTypeName: string | null;
    capacity: { value: number; unit: string | null } | null;
    requiresExitWeighing: boolean;
    tareWeight: number | null;
    isActive: boolean;
    assignedDrivers: string[];
};

export type PlateLookupOpenTrip = {
    id: string;
    tripNumber: number;
    status: DisposalTripStatus;
    ticketNumber: number | null;
    serviceDate: string;
    driverName: string | null;
    unloadedAt: string | null;
    unloadedSource: DisposalUnloadSource | null;
    unloadConfirmationRequired: boolean;
    netWeightMethod: NetWeightMethod | null;
};

export type PlatePendingService = WeighingTripService & { parkEntryType: ParkEntryType };

export type PlateUpcomingService = {
    id: string;
    serviceNumber: string | null;
    label: string | null;
    pickupTime: string | null;
    status: ScheduledServiceStatus;
    clientName: string | null;
};

export type PlateClientOwner = {
    id: string;
    name: string;
};

export type PlateClientDelivery = {
    id: string;
    serviceNumber: string | null;
    label: string | null;
    serviceDate: string;
    pickupTime: string | null;
    status: ScheduledServiceStatus;
    overdue: boolean;
};

export type PlateLastWeighing = {
    tripId: string;
    serviceDate: string;
    tripNumber: number;
    ticketNumber: number | null;
    tare: number | null;
    entryWeight: number | null;
    netWeight: number | null;
    netWeightMethod: NetWeightMethod | null;
    exitAt: string | null;
};

export type PlateHistoryEntry = {
    clientName: string | null;
    generatorName: string;
    wasteTypeName: string | null;
    manifestNumber: string | null;
};

export type PlateHistoryItem = {
    id: string;
    serviceDate: string;
    tripNumber: number;
    ticketNumber: number | null;
    status: DisposalTripStatus;
    entryWeight: number | null;
    exitWeight: number | null;
    netWeight: number | null;
    tareWeight: number | null;
    netWeightMethod: NetWeightMethod | null;
    exitAt: string | null;
    parkEntryTypes: ParkEntryType[];
    entries: PlateHistoryEntry[];
};

export type PlateLookupResult = {
    vehicle: PlateLookupVehicle;
    openTrip: PlateLookupOpenTrip | null;
    pendingServices: PlatePendingService[];
    upcomingServices: PlateUpcomingService[];
    clientOwner: PlateClientOwner | null;
    clientDeliveries: PlateClientDelivery[];
    deliveryWindow: PlateDeliveryWindow | null;
    lastWeighing: PlateLastWeighing | null;
    history: PlateHistoryItem[];
};

export type WeighingVehicle = {
    id: string;
    plate: string;
    name: string | null;
    requiresExitWeighing: boolean;
    tareWeight: number | null;
};

export type WeighingTripDetail = {
    trip: DisposalTrip;
    vehicle: WeighingVehicle;
    services: WeighingTripService[];
    origins: WeighingCatalogItem[];
    declaredWeight: KgTotal;
};

export type ScheduledServiceWeighingInfo = {
    tripId: string;
    tripNumber: number;
    ticketNumber: number | null;
    plate: string;
    entryWeight: number | null;
    exitWeight: number | null;
    netWeight: number | null;
    tareWeight: number | null;
    netWeightMethod: NetWeightMethod | null;
    entryAt: string | null;
    exitAt: string | null;
    servedRequestsCount: number;
    tripServicesCount: number;
    manifestNumber: string | null;
    wasteTypeIds: string[];
};

export type ScaleReading = {
    weight: number;
    readAt: string;
};
