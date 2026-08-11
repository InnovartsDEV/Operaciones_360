import type { SelectableTariff } from './tariff';

export type WasteRequestChannel = 'PUBLIC' | 'INTERNAL';

export type WasteRequestPaymentTerms = 'CONTADO' | 'CREDITO';

export type WasteRequestStatus =
    | 'PENDIENTE'
    | 'PROGRAMADA'
    | 'PENDIENTE_VALIDACION_CARTERA'
    | 'RETENIDA_CARTERA'
    | 'PENDIENTE_VALIDACION_CLIENTE'
    | 'PENDIENTE_COTIZACION'
    | 'COTIZADA'
    | 'ACEPTADA_CLIENTE'
    | 'RECHAZADA_CLIENTE';

export type WasteRequest = {
    id: string;
    organizationId: string;
    folio: string;
    channel: WasteRequestChannel;
    status: WasteRequestStatus;
    requesterDocumentTypeId: string;
    requesterDocumentNumber: string;
    requesterRut: string | null;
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
    paymentTerms: WasteRequestPaymentTerms;
    creditStudyAuthorized: boolean;
    clientId: string | null;
    tariffId: string | null;
    tariffValue: number | null;
    carteraHasOverdue: boolean | null;
    carteraCheckedAt: string | null;
    statusReason: string | null;
    statusChangedAt: string | null;
    statusChangedBy: string | null;
    submittedAt: string;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export type WasteRequestDocument = {
    id: string;
    wasteRequestId: string | null;
    draftId: string | null;
    documentKind: string;
    originalName: string;
    storagePath: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
};

// Anonymous (PUBLIC channel) precheck result omits clientId/name/figures;
// "known/unknown" is the minimum the flow already reveals by branching on
// documents. existingClient is only ever populated for the INTERNAL channel
// (authenticated analyst) — never send client PII through the anonymous
// public endpoint, or a document number becomes an enumeration vector.
export type WasteRequestPrecheckResult = {
    isNewClient: boolean;
    hasOverdue: boolean;
    carteraCheckFailed: boolean;
    requiredDocumentCodes: string[];
    tariffs: SelectableTariff[];
    existingClient: {
        name: string;
        email: string | null;
        phone: string | null;
    } | null;
};

export type WasteRequestDraftCreated = {
    id: string;
    token: string;
    expiresAt: string;
};
