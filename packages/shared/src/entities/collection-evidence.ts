import type { ScheduledServiceExecutionResult } from './fixed-route';
import type { DisposalTripStatus } from './disposal-trip';
import type { WasteRequest, WasteRequestStatus } from './waste-request';

export type CollectionEvidencePhoto = {
    id: string;
    mimeType: string;
};

export type CollectionEvidenceDischarge = {
    wasteTypeName: string | null;
    quantity: number;
    measurementUnitName: string | null;
};

export type CollectionEvidence = {
    scheduledServiceId: string;
    serviceNumber: string | null;
    clientName: string | null;
    executionResult: ScheduledServiceExecutionResult;
    recordedAt: string;
    manifestNumber: string | null;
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

export type ClientPortalWasteRequest = WasteRequest & {
    collectionEvidence: CollectionEvidence | null;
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
    manifestNumber: string | null;
    wasteRequest: ClientPortalWeighingRequest | null;
    collectionEvidence: CollectionEvidence | null;
};

export type ClientPortalWeighing = {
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
    sharedTrip: boolean;
    services: ClientPortalWeighingService[];
};
