import type {
    ScheduledService,
    ScheduledServicePriority,
    ScheduledServiceSource,
    ScheduledServiceStatus,
} from './fixed-route';

export const SCHEDULE_SERVICE_STATUSES: readonly ScheduledServiceStatus[] = [
    'PROGRAMADO',
    'CONFIRMADO',
    'EN_RUTA',
    'RECOLECTANDO',
    'PENDIENTE_INGRESO',
    'EJECUTADO',
    'CANCELADO',
];

export const SCHEDULE_SERVICE_PRIORITIES: readonly ScheduledServicePriority[] = ['BAJA', 'MEDIA', 'ALTA', 'URGENTE'];

export const SCHEDULE_SERVICE_SOURCES: readonly ScheduledServiceSource[] = ['FIXED_ROUTE', 'AD_HOC'];

export type ScheduleServiceRow = ScheduledService & {
    vehiclePlate: string | null;
    vehicleName: string | null;
    vehicleTypeId: string | null;
    driverDisplayName: string | null;
    fixedRouteName: string | null;
    address: string | null;
    rescheduledFrom: string | null;
};

export type ScheduleServicesPage = {
    items: ScheduleServiceRow[];
    total: number;
    previousVehicleId: string | null;
};

export type ScheduleWeekSummaryEntry = {
    vehicleId: string;
    date: string;
    count: number;
    load: number;
};

export type ScheduleExpectedWaste = {
    wasteTypeName: string | null;
    quantity: number;
    unitName: string | null;
    treatmentName: string | null;
};

export type ScheduleServiceDetail = {
    serviceId: string;
    address: string | null;
    lat: number | null;
    lng: number | null;
    zoneName: string | null;
    disposalSiteName: string | null;
    disposalSiteAddress: string | null;
    disposalSiteLat: number | null;
    disposalSiteLng: number | null;
    deliveryAddress: string | null;
    deliveryLat: number | null;
    deliveryLng: number | null;
    fixedRouteName: string | null;
    weekdays: string[];
    expectedWaste: ScheduleExpectedWaste[];
    rescheduledFrom: string | null;
};
