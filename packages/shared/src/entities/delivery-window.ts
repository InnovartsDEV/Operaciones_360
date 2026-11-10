import type { DeliveryWindowStatus } from '../schemas/delivery-window';

export type ClientDeliveryWindowWaste = {
    wasteTypeId: string;
    wasteTypeName: string;
    quantity: number | null;
    measurementUnitId: string | null;
    measurementUnitName: string | null;
};

export type ClientDeliveryWindowEntry = {
    scheduledServiceId: string;
    serviceNumber: string | null;
    serviceDate: string;
    arrivedAt: string | null;
    tripId: string | null;
    ticketNumber: number | null;
    allocatedKg: number | null;
    outsideWindow: boolean;
};

export type ClientDeliveryWindow = {
    id: string;
    externalRequestId: string;
    requestFolio: string | null;
    clientId: string;
    vehicleId: string;
    vehiclePlate: string;
    driverId: string;
    driverName: string;
    startDate: string;
    endDate: string;
    startTime: string;
    endTime: string;
    status: DeliveryWindowStatus;
    closedAt: string | null;
    closedReason: string | null;
    changeInReview: boolean;
    wastes: ClientDeliveryWindowWaste[];
    entries: ClientDeliveryWindowEntry[];
    deliveredKg: number;
    createdAt: string;
};

export type DeliveryWindowProgress = {
    requestedKg: number | null;
    deliveredKg: number;
};

export type PlateDeliveryWindow = {
    id: string;
    externalRequestId: string;
    requestFolio: string | null;
    startDate: string;
    endDate: string;
    startTime: string;
    endTime: string;
    entriesCount: number;
    requestedKg: number | null;
    deliveredKg: number;
    outsideReason: string | null;
};
