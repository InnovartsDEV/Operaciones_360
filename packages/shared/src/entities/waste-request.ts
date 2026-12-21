import type { OrderWorkflowStateRef } from '../workflow/order-stage';
import type { SelectableTarifaResiduo, SelectableTarifaVehiculo } from './tarifa';
import type { TreatmentWithDisposalSite } from './treatment';
import type { ScheduledServiceStatus } from './fixed-route';
import type { DeliveryProposal } from './delivery-proposal';
import type { ClientDeliveryWindow } from './delivery-window';
import type { DisposalTripStatus } from './disposal-trip';
import type { GeneratorRef } from './generator';

export type WasteRequestChannel = 'PORTAL' | 'INTERNAL';

export type WasteRequestContractType = 'PUBLIC' | 'PRIVATE' | 'MIXTO';

export type WasteRequestPaymentTerms = 'CONTADO' | 'CREDITO';

export type WasteRequestStatus =
    | 'PENDIENTE'
    | 'BLOQUEADA'
    | 'PENDIENTE_COTIZACION'
    | 'COTIZADA'
    | 'PROGRAMADA'
    | 'EN_EJECUCION'
    | 'PENDIENTE_CREACION_SIESA'
    | 'RECHAZADA_CLIENTE'
    | 'CERRADA'
    | 'RECHAZADA';

export type WasteRequestService = {
    id: string;
    serviceNumber: string | null;
    requestSequence: number | null;
    status: ScheduledServiceStatus;
    isClientDelivery: boolean;
    deliveryWindowId: string | null;
    vehicleId: string;
    vehiclePlate: string | null;
    driverId: string | null;
    driverName: string | null;
    serviceDate: string;
    pickupTime: string | null;
    durationMinutes: number | null;
    confirmedAt: string | null;
    startedAt: string | null;
    arrivedAt: string | null;
    completedAt: string | null;
    weighedAt: string | null;
    disposalTripId: string | null;
    disposalTripStatus: DisposalTripStatus | null;
    ticketNumber: number | null;
};

export type WasteRequestItem = {
    id: string;
    wasteRequestId: string;
    wasteTypeId: string;
    wasteType: { id: string; code: string; name: string } | null;
    approximateQuantity: number;
    measurementUnitId: string;
    tarifaResiduoId: string | null;
    tariffValue: number | null;
    listTariffValue: number | null;
    lineValue: number | null;
    treatmentId: string | null;
    treatment?: { id: string; name: string; active: boolean } | null;
    disposalSiteId: string | null;
};

export type WasteRequestProgressItem = {
    itemId: string;
    wasteTypeId: string;
    wasteTypeName: string | null;
    requestedKg: number | null;
    deliveredKg: number;
};

export type WasteRequestProgressTrip = {
    tripId: string;
    ticketNumber: number | null;
    plate: string;
    serviceDate: string;
    allocatedKg: number;
};

export type WasteRequestProgress = {
    requestedKg: number | null;
    deliveredKg: number;
    shortfallKg: number | null;
    overageKg: number | null;
    percent: number | null;
    tolerancePercent: number;
    closeSuggested: boolean;
    items: WasteRequestProgressItem[];
    otherKg: number;
    trips: WasteRequestProgressTrip[];
    updatedAt: string | null;
};

export const WASTE_REQUEST_PROGRESS_NOTICES = ['CLOSE_SUGGESTED', 'OVERAGE', 'SHORTFALL', 'ALL_WEIGHED'] as const;
export type WasteRequestProgressNotice = (typeof WASTE_REQUEST_PROGRESS_NOTICES)[number];

export type ContractVehicle = {
    plate: string;
    nombres?: string;
    apellidos?: string;
    identificacion?: string;
    vehicleType?: string;
    driver?: string;
    driverDocument?: string;
    arl?: string;
};

export type WasteRequestDeliveryVehicle = {
    id: string;
    plate: string;
    name: string | null;
    vehicleTypeName: string | null;
    isPrincipal: boolean;
    isActive: boolean;
};

export type WasteRequest = {
    id: string;
    organizationId: string;
    folio: string;
    channel: WasteRequestChannel;
    status: WasteRequestStatus;
    workflowState: OrderWorkflowStateRef;
    requesterDocumentTypeId: string;
    requesterDocumentType?: { id: string; name: string; code: string } | null;
    requesterDocumentNumber: string;
    requesterRut: string | null;
    requesterName: string;
    requesterEmail: string;
    requesterPhone: string;
    legalRepresentative: string | null;
    legalRepresentativeDocument: string | null;
    legalRepresentativeDocumentPlace: string | null;
    isPublicUtility: boolean;
    nuapCode: string | null;
    contractType: WasteRequestContractType | null;
    generators: GeneratorRef[];
    requiresTransport: boolean;
    vehicleTypeId: string | null;
    axleConfigurationId: string | null;
    manualTrips: number | null;
    tripsCount: number | null;
    tarifaVehiculoId: string | null;
    vehicleTariffValue: number | null;
    listVehicleTariffValue: number | null;
    transportValue: number | null;
    pickupAddress: string | null;
    pickupDepartment: string | null;
    pickupCity: string | null;
    pickupLat: number | null;
    pickupLng: number | null;
    pickupFrequencyId: string | null;
    pickupStartDate: string | null;
    pickupWeekdays: string[];
    dropoffAddress: string | null;
    dropoffDepartment: string | null;
    dropoffCity: string | null;
    dropoffLat: number | null;
    dropoffLng: number | null;
    observations: string | null;
    dataProcessingAccepted: boolean;
    paymentTerms: WasteRequestPaymentTerms;
    creditStudyAuthorized: boolean;
    clientId: string;
    clientSiesaVerified: boolean;
    items: WasteRequestItem[];
    tariffValue: number | null;
    carteraHasOverdue: boolean | null;
    carteraCheckFailed: boolean | null;
    carteraCheckedAt: string | null;
    carteraOverdueApproved: boolean;
    assignedMemberId: string | null;
    assignedMember: {
        id: string;
        user: { name: string; email: string | null };
    } | null;
    pendienteDeProgramacion: boolean;
    progress?: WasteRequestProgress;
    quotedValue: number | null;
    quoteVatRate: number | null;
    quoteVatValue: number | null;
    quoteObservations: string | null;
    quoteRespondedAt: string | null;
    contractStartDate: string | null;
    contractEndDate: string | null;
    contractDurationMonths: number | null;
    contractVehicles: ContractVehicle[] | null;
    deliveryVehicleIds: string[];
    deliveryPrincipalVehicleId: string | null;
    deliveryDate: string | null;
    deliveryVehicles?: WasteRequestDeliveryVehicle[];
    deliveryProposal?: DeliveryProposal | null;
    deliveryProposals?: DeliveryProposal[];
    deliveryWindows?: ClientDeliveryWindow[];
    canAddDeliveryVehicle?: boolean;
    services: WasteRequestService[];
    nextService: WasteRequestService | null;
    overdue: boolean;
    docsPendientes?: boolean;
    statusReason: string | null;
    statusChangedAt: string | null;
    statusChangedBy: string | null;
    statusChangedByName?: string | null;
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
    externalDocumentId: string | null;
    templateCode: string | null;
};

export type WasteRequestPrecheckResult = {
    isNewClient: boolean;
    hasOverdue: boolean;
    carteraCheckFailed: boolean;
    requiredDocumentCodes: string[];
    tariffs: SelectableTarifaResiduo[];
    vehicleTariffs: SelectableTarifaVehiculo[];
    existingClient: {
        name: string;
        email: string | null;
        phone: string | null;
        legalRepresentative: string | null;
        legalRepresentativeDocument: string | null;
        legalRepresentativeDocumentPlace: string | null;
    } | null;
};

export type PortalClientProfile = {
    name: string;
    documentNumber: string | null;
    email: string | null;
    phone: string | null;
    siesaVerified: boolean;
};

export type WasteRequestCarteraStatus = {
    hasOverdue: boolean;
    checkFailed: boolean;
};

export type WasteRequestDraftCreated = {
    id: string;
    expiresAt: string;
};

export type WasteTypeCatalog = {
    treatments: TreatmentWithDisposalSite[];
    tariffs: SelectableTarifaResiduo[];
};

export type WasteRequestReportsSummary = {
    total: number;
    byStatus: Partial<Record<WasteRequestStatus, number>>;
    proposalsSent: number;
    proposalsAccepted: number;
    proposalsRejected: number;
    convertedToContract: number;
    conversionRate: number;
    byMember: Array<{ memberId: string; memberName: string; count: number }>;
};
