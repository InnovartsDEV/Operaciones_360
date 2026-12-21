import type { ScheduledServiceExecutionResult, ScheduledServiceStatus } from './fixed-route';
import type { DisposalTripStatus, NetWeightMethod, ParkEntryType } from './disposal-trip';
import type { WasteRequest, WasteRequestStatus } from './waste-request';

export type CollectionEvidencePhoto = {
    id: string;
    mimeType: string;
};

export type CollectionEvidenceDischarge = {
    wasteTypeName: string | null;
    quantity: number;
    measurementUnitName: string | null;
    disposalCellName: string | null;
};

export type CollectionEvidence = {
    scheduledServiceId: string;
    serviceNumber: string | null;
    clientName: string | null;
    executionResult: ScheduledServiceExecutionResult;
    recordedAt: string;
    manifestNumber: string | null;
    receivedByName: string | null;
    receivedByDocument: string | null;
    signature: CollectionEvidencePhoto | null;
    discharges: CollectionEvidenceDischarge[];
    photos: CollectionEvidencePhoto[];
};

export type WeighingTripEvidence = {
    scheduledServiceId: string;
    serviceNumber: string | null;
    label: string | null;
    clientName: string | null;
    collection: CollectionEvidence | null;
};

export type ClientPortalWeighingLink = {
    organizationId?: string;
    tripId: string;
    ticketNumber: number | null;
    status: DisposalTripStatus;
    entryAt: string | null;
    exitAt: string | null;
};

export type ClientPortalRequestServiceDetail = {
    serviceId: string;
    collectionEvidence: CollectionEvidence | null;
    weighing: ClientPortalWeighingLink | null;
};

export type ClientPortalWasteRequest = WasteRequest & {
    serviceDetails: ClientPortalRequestServiceDetail[];
};

export type ClientPortalWeighingRequest = {
    id: string;
    folio: string;
    status: WasteRequestStatus;
};

export type ClientPortalWeighingService = {
    scheduledServiceId: string;
    wasteTypeName: string | null;
    originName: string | null;
    treatmentName: string | null;
    disposalSiteName: string | null;
    generatorName: string;
    generatorDocument: string | null;
    manifestNumber: string | null;
    wasteRequest: ClientPortalWeighingRequest | null;
    collectionEvidence: CollectionEvidence | null;
};

export type ClientPortalWeighing = {
    organizationId?: string;
    tripId: string;
    ticketNumber: number | null;
    status: DisposalTripStatus;
    plate: string;
    vehicleTypeName: string | null;
    driverName: string | null;
    entryAt: string | null;
    entryWeight: number | null;
    exitAt: string | null;
    exitWeight: number | null;
    netWeight: number | null;
    tareWeight: number | null;
    netWeightMethod: NetWeightMethod | null;
    unloadedAt: string | null;
    sharedTrip: boolean;
    parkEntryTypes: ParkEntryType[];
    services: ClientPortalWeighingService[];
};

export type ClientPortalNotificationType = 'COLLECTION_RECORDED';

export type ClientPortalNotification = {
    id: string;
    type: ClientPortalNotificationType;
    title: string;
    body: string;
    scheduledServiceId: string | null;
    wasteRequestId: string | null;
    readAt: string | null;
    createdAt: string;
};

export type ClientPortalNotificationList = {
    items: ClientPortalNotification[];
    unreadCount: number;
};

export type ClientPortalServiceTab = 'activos' | 'realizados';

export type ClientPortalServiceWaste = {
    wasteTypeName: string | null;
    quantity: number | null;
    unitName: string | null;
};

export type ClientPortalService = {
    id: string;
    serviceNumber: string | null;
    serviceDate: string;
    pickupTime: string | null;
    status: ScheduledServiceStatus;
    fixedRouteName: string | null;
    isClientDelivery?: boolean;
    vehicleId?: string;
    driverId?: string | null;
    referenceRequest?: { id: string; folio: string } | null;
    wasteRequest: ClientPortalWeighingRequest | null;
    wastes: ClientPortalServiceWaste[];
};

export type ClientPortalServiceDetail = ClientPortalService & {
    confirmedAt: string | null;
    startedAt: string | null;
    arrivedAt: string | null;
    completedAt: string | null;
    collectionEvidence: CollectionEvidence | null;
    weighing: ClientPortalWeighingLink | null;
};
