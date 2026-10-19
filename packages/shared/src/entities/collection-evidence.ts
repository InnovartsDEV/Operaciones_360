import type { ScheduledServiceExecutionResult } from './fixed-route';
import type { WasteRequest } from './waste-request';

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
    servicesAttendedCount: number;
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
