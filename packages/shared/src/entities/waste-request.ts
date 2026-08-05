export type WasteRequestChannel = 'PUBLIC' | 'INTERNAL';

export type WasteRequestStatus =
    | 'PENDIENTE'
    | 'PROGRAMADA'
    | 'PENDIENTE_VALIDACION_CARTERA'
    | 'RETENIDA_CARTERA';

export type WasteRequest = {
    id: string;
    organizationId: string;
    folio: string;
    channel: WasteRequestChannel;
    status: WasteRequestStatus;
    requesterDocumentTypeId: string;
    requesterDocumentNumber: string;
    requesterName: string;
    requesterEmail: string;
    requesterPhone: string;
    isPublicUtility: boolean;
    nuapCode: string | null;
    wasteTypeId: string;
    approximateQuantity: number;
    measurementUnitId: string;
    requiresTransport: boolean;
    vehicleTypeId: string | null;
    pickupAddress: string | null;
    pickupFrequencyId: string | null;
    observations: string | null;
    dataProcessingAccepted: boolean;
    creditStudyAuthorized: boolean;
    clientId: string | null;
    carteraHasOverdue: boolean | null;
    carteraCheckedAt: string | null;
    submittedAt: string;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export type WasteRequestDocument = {
    id: string;
    wasteRequestId: string;
    documentKind: string;
    originalName: string;
    storagePath: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
};
