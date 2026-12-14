import type {
  GeneratorRef,
  OrderWorkflowStateRef,
  WasteRequestStatus,
} from '@repo/shared';
import type {
  WasteRequestChannel,
  WasteRequestPaymentTerms,
} from '@prisma/client';

export const asOrderStatus = (status: string): WasteRequestStatus =>
  status as WasteRequestStatus;
import type {
  ContractVehicle,
  DeliveryProposal,
  DisposalTripStatus,
  ScheduledServiceStatus,
  WasteRequestDeliveryVehicle,
  WasteRequestProgress,
} from '@repo/shared';

export interface WasteRequestItem {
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
  requestedKg: number | null;
  deliveredKg: number;
  treatmentId: string | null;
  treatment: { id: string; name: string; active: boolean } | null;
  disposalSiteId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WasteRequestService {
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
  serviceDate: Date;
  pickupTime: string | null;
  durationMinutes: number | null;
  confirmedAt: Date | null;
  startedAt: Date | null;
  arrivedAt: Date | null;
  completedAt: Date | null;
  weighedAt: Date | null;
  disposalTripId: string | null;
  disposalTripStatus: DisposalTripStatus | null;
  ticketNumber: number | null;
}

export interface WasteRequest {
  id: string;
  organizationId: string;
  folio: string;
  channel: WasteRequestChannel;
  status: WasteRequestStatus;
  workflowVersionId: string;
  workflowState: OrderWorkflowStateRef;
  requesterDocumentTypeId: string;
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
  contractType: string | null;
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
  pickupStartDate: Date | null;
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
  carteraCheckedAt: Date | null;
  carteraOverdueApproved: boolean;
  assignedMemberId: string | null;
  assignedMember: {
    id: string;
    user: { name: string; email: string | null };
  } | null;
  pendienteDeProgramacion: boolean;
  requestedKg: number | null;
  deliveredKg: number;
  progressUpdatedAt: Date | null;
  closeSuggestedAt: Date | null;
  overageNotifiedAt: Date | null;
  shortfallNotifiedAt: Date | null;
  progress?: WasteRequestProgress;
  quotedValue: number | null;
  quoteVatRate: number | null;
  quoteVatValue: number | null;
  quoteObservations: string | null;
  quoteRespondedAt: Date | null;
  contractStartDate: Date | null;
  contractEndDate: Date | null;
  contractDurationMonths: number | null;
  contractVehicles: ContractVehicle[] | null;
  deliveryVehicleIds: string[];
  deliveryPrincipalVehicleId: string | null;
  deliveryDate: Date | null;
  deliveryVehicles?: WasteRequestDeliveryVehicle[];
  deliveryProposal?: DeliveryProposal | null;
  deliveryProposals?: DeliveryProposal[];
  services: WasteRequestService[];
  nextService: WasteRequestService | null;
  overdue: boolean;
  statusReason: string | null;
  statusChangedAt: Date | null;
  statusChangedBy: string | null;
  submittedAt: Date;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
