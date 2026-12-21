import type { ScheduledServiceExecutionResult, ScheduledServiceSource, ScheduledServiceStatus } from './fixed-route';
import type { OrganizationBranding } from './organization-branding';
import type { OrganizationModuleCode } from '../lib/organization-modules';
import type { DisposalTripStatus } from './disposal-trip';
import type { DriverAppSettings } from './organization-settings';

export type DriverDailyKpis = {
    date: string;
    assigned: number;
    completed: number;
    onTime: number;
    compliancePct: number;
    kmTraveled: number;
};

export type DriverProfile = {
    driver: {
        id: string;
        name: string;
        email: string;
        phone: string | null;
        role: string;
    };
    organization: {
        id: string;
        name: string;
        logoUrl: string | null;
        modules: OrganizationModuleCode[];
        wasteEnabled: boolean;
        driverApp: DriverAppSettings;
        branding: OrganizationBranding;
    };
    route: { id: string; name: string | null } | null;
    zone: { id: string; name: string } | null;
    kpis: DriverDailyKpis;
};

export type DriverServiceOrigin = 'FIXED_ROUTE' | 'AD_HOC' | 'WASTE_REQUEST';
export type DriverServiceKind = 'PICKUP' | 'DELIVERY';

export type DriverServiceItem = {
    id: string;
    serviceNumber: string | null;
    serviceDate: string;
    pickupTime: string | null;
    status: ScheduledServiceStatus;
    sourceType: ScheduledServiceSource;
    origin: DriverServiceOrigin;
    kind: DriverServiceKind;
    clientName: string | null;
    label: string | null;
    address: string | null;
    lat: number | null;
    lng: number | null;
    confirmedAt: string | null;
    startedAt: string | null;
    arrivedAt: string | null;
    completedAt: string | null;
    executionResult: ScheduledServiceExecutionResult | null;
    wasteTypes: { id: string; name: string }[];
};

export type DriverHistoryPage = {
    items: DriverServiceItem[];
    total: number;
    page: number;
    pageSize: number;
};

export type DriverNotification = {
    id: string;
    subject: string;
    template: string;
    status: 'QUEUED' | 'SENT' | 'FAILED';
    date: string;
};

export type DriverSupportContact = {
    name: string;
    email: string;
};

export type DriverSupportInfo = {
    organizationName: string;
    contacts: DriverSupportContact[];
};

export type DriverRouteSummary = {
    id: string;
    name: string | null;
    weekdays: string[];
    zone: { id: string; name: string } | null;
    vehiclePlate: string | null;
    stopCount: number;
    runsToday: boolean;
    rescheduledToday: boolean;
    startedToday: boolean;
};

export type DriverRouteStopDetail = {
    id: string;
    order: number;
    clientId: string;
    clientName: string | null;
    address: string | null;
    lat: number | null;
    lng: number | null;
    locationSource: 'stop' | 'client_estimate' | null;
    todayStatus: ScheduledServiceStatus | null;
    todayScheduledServiceId: string | null;
    todayCompletedAt: string | null;
    todayExclusion: DriverRouteStopExclusion | null;
};

export type DriverRouteStopExclusion = {
    rescheduledTo: string | null;
    reason: string | null;
};

export type DriverRouteDetail = {
    id: string;
    name: string | null;
    weekdays: string[];
    zone: { id: string; name: string } | null;
    vehiclePlate: string | null;
    disposalSite: DriverDisposalSite | null;
    stops: DriverRouteStopDetail[];
    crew: DriverRouteCrewMember[];
    departure: DriverRouteDeparture | null;
    vehicleDeparture: DriverRouteVehicleDeparture | null;
};

export type VehicleDepartureSource = 'VEHICULO' | 'RUTA_FIJA';

export type DriverRouteVehicleDeparture = {
    departedAt: string;
    source: VehicleDepartureSource;
};

export type DriverVehicleDeparture = {
    departedAt: string;
    source: VehicleDepartureSource;
    checklist: Record<string, boolean>;
};

export type DriverVehicleDepartureStatus = {
    vehicleId: string;
    plate: string;
    name: string | null;
    departure: DriverVehicleDeparture | null;
};

export type DriverRouteCrewMember = {
    id: string;
    name: string;
    role: string | null;
};

export type DriverRouteDeparture = {
    id: string;
    fixedRouteId: string;
    serviceDate: string;
    departedAt: string;
    lat: number | null;
    lng: number | null;
};

export type DriverDisposalSite = {
    id: string;
    name: string;
    address: string | null;
    schedule: string | null;
    lat: number | null;
    lng: number | null;
};

export type DriverDeliveryPoint = {
    address: string | null;
    lat: number | null;
    lng: number | null;
};

export type DriverWasteType = {
    id: string;
    name: string;
    code?: string;
    hazardous?: boolean;
    ordinary?: boolean;
};

export type DriverMeasurementUnit = {
    id: string;
    code: string;
    name: string;
};

export type DriverCollectionDischarge = {
    wasteTypeId: string;
    wasteTypeName: string;
    quantity: number;
    measurementUnitId: string | null;
    measurementUnitName: string | null;
};

export type DriverCollectionPhoto = {
    id: string;
    mimeType: string;
};

export type DriverServiceCollection = {
    manifestNumber: string | null;
    receivedByName: string | null;
    receivedByDocument: string | null;
    signature: DriverCollectionPhoto | null;
    photos: DriverCollectionPhoto[];
    discharges: DriverCollectionDischarge[];
};

export type DriverServiceDetail = DriverServiceItem & {
    vehicleDeparted: boolean;
    collection: DriverServiceCollection | null;
    disposalSites: DriverDisposalSite[];
    delivery: DriverDeliveryPoint | null;
    fixedRouteId: string | null;
    fixedRouteName: string | null;
    entryAt: string | null;
};

export type DriverDisposalVehicle = {
    id: string;
    plate: string;
    name: string | null;
};

export type DriverDisposalTrip = {
    id: string;
    tripNumber: number;
    status: DisposalTripStatus;
    entryAt: string | null;
    exitAt: string | null;
    unloadedAt: string | null;
    requiresExitWeighing: boolean;
    unloadConfirmationRequired: boolean;
};

export type DriverDisposalCellWasteType = {
    id: string;
    name: string;
};

export type DriverDisposalCell = DriverDisposalSite & {
    wasteTypes: DriverDisposalCellWasteType[];
};

export type DriverDisposalStatus = 'GO_TO_DISPOSAL' | 'EN_PLANTA' | 'FINALIZADO';

export type DriverDisposal =
    | { status: 'NONE' }
    | {
          status: DriverDisposalStatus;
          sites: DriverDisposalSite[];
          cells: DriverDisposalCell[];
          vehicle: DriverDisposalVehicle | null;
          trip: DriverDisposalTrip | null;
          pendingServiceCount: number;
      };
