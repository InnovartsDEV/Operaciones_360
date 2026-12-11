import type { WasteRequestChannel } from '@prisma/client';
import type { WasteRequestStatus } from '@repo/shared';
import type { OrderTransitionRecord } from '../../../order-workflow/domain/order-transition';
import type {
  ContractVehicle,
  CreateWasteRequest,
  UpdateWasteRequest,
  WasteRequestDeliveryInput,
  WasteRequestDisplayStatus,
} from '@repo/shared';
import type { WasteRequest } from '../entities/waste-request.entity';

export const WASTE_REQUEST_REPOSITORY = Symbol('WASTE_REQUEST_REPOSITORY');

export type WasteRequestClientStatus = 'NEW' | 'EXISTING';

export type WasteRequestListQuery = {
  status?: WasteRequestDisplayStatus;
  search?: string;
  clientId?: string;
  treatmentId?: string;
  wasteTypeId?: string;
  clientStatus?: WasteRequestClientStatus;
  assignedMemberId?: string;
  overdue?: boolean;
  readyToClose?: boolean;
  requiresTransport?: boolean;
  limit: number;
  offset: number;
};

export type WasteRequestPage = {
  items: WasteRequest[];
  total: number;
};

export type WasteRequestItemToCreate = {
  wasteTypeId: string;
  approximateQuantity: number;
  measurementUnitId: string;
  tarifaResiduoId: string | null;
  tariffValue: number | null;
  listTariffValue: number | null;
  lineValue: number | null;
  requestedKg: number | null;
  treatmentId: string | null;
  disposalSiteId: string | null;
};

export type WasteRequestToCreate = Omit<CreateWasteRequest, 'items'> & {
  delivery: WasteRequestDeliveryInput | null;
  channel: WasteRequestChannel;
  status: WasteRequestStatus;
  statusReason: string | null;
  pendienteDeProgramacion: boolean;
  workflowVersionId: string;
  transition: OrderTransitionRecord;
  clientId: string;
  tariffValue: number | null;
  tripsCount: number | null;
  requestedKg: number | null;
  tarifaVehiculoId: string | null;
  vehicleTariffValue: number | null;
  listVehicleTariffValue: number | null;
  transportValue: number | null;
  items: WasteRequestItemToCreate[];
  carteraHasOverdue: boolean | null;
  carteraCheckFailed: boolean | null;
  carteraCheckedAt: Date | null;
  draftId?: string | null;
  assignedMemberId?: string | null;
};

export type WasteRequestCarteraUpdate = {
  carteraHasOverdue?: boolean | null;
  carteraCheckFailed?: boolean | null;
  carteraCheckedAt?: Date | null;
  updatedAt: Date;
};

export type WasteRequestStatusUpdate = {
  status?: WasteRequestStatus;
  statusReason?: string | null;
  statusChangedAt?: Date;
  statusChangedBy?: string | null;
  transition?: OrderTransitionRecord;
  carteraHasOverdue?: boolean | null;
  carteraCheckFailed?: boolean | null;
  carteraCheckedAt?: Date | null;
  carteraOverdueApproved?: boolean;
  assignedMemberId?: string | null;
  pendienteDeProgramacion?: boolean;
  quotedValue?: number | null;
  quoteVatRate?: number | null;
  quoteVatValue?: number | null;
  quoteObservations?: string | null;
  quoteRespondedAt?: Date | null;
  deliveryPrincipalVehicleId?: string | null;
  deliveryDate?: Date | null;
  expectedStatus?: WasteRequestStatus;
  idempotencyKey?: string;
};

export type WasteRequestToUpdate = Omit<UpdateWasteRequest, 'items'> & {
  delivery?: WasteRequestDeliveryInput | null;
  items: WasteRequestItemToCreate[];
  tariffValue: number | null;
  tripsCount: number | null;
  requestedKg: number | null;
  tarifaVehiculoId: string | null;
  vehicleTariffValue: number | null;
  listVehicleTariffValue: number | null;
  transportValue: number | null;
};

export type WasteRequestQuotePricing = {
  items: { id: string; tariffValue: number; lineValue: number }[];
  vehicleTariffValue?: number;
  transportValue?: number | null;
};

export type WasteRequestItemTariffAssignment = {
  id: string;
  tarifaResiduoId: string | null;
  tariffValue: number | null;
  listTariffValue: number | null;
  lineValue: number | null;
  treatmentId: string | null;
  disposalSiteId: string | null;
};

export type WasteRequestTransportTariffAssignment = {
  tarifaVehiculoId: string | null;
  vehicleTariffValue: number | null;
  listVehicleTariffValue: number | null;
  transportValue: number | null;
};

export type WasteRequestContractData = {
  startDate: string;
  endDate: string;
  durationMonths: number;
  vehicles: ContractVehicle[] | null;
};

export type NegotiatedClientTariffs = {
  clientId: string;
  residuos: { tarifaResiduoId: string; negotiatedValue: number | null }[];
  vehiculo: { tarifaVehiculoId: string; negotiatedValue: number | null } | null;
};

export type ClientPortalOwnership = {
  organizationId: string;
  clientId: string;
};

export interface WasteRequestRepositoryPort {
  create(
    organizationId: string,
    data: WasteRequestToCreate,
  ): Promise<WasteRequest>;
  findAll(
    organizationId: string,
    query: WasteRequestListQuery,
  ): Promise<WasteRequestPage>;
  findById(id: string): Promise<WasteRequest | null>;
  update(id: string, data: WasteRequestToUpdate): Promise<WasteRequest>;
  updateStatus(
    id: string,
    data: WasteRequestStatusUpdate,
  ): Promise<WasteRequest>;
  updateCartera(
    id: string,
    data: WasteRequestCarteraUpdate,
  ): Promise<WasteRequest>;
  findForClientPortal(
    accounts: ClientPortalOwnership[],
  ): Promise<WasteRequest[]>;
  remove(id: string): Promise<WasteRequest>;
  applyQuote(
    id: string,
    pricing: WasteRequestQuotePricing,
    status: WasteRequestStatusUpdate,
    contract: WasteRequestContractData,
  ): Promise<WasteRequest>;
  acceptQuote(
    id: string,
    status: WasteRequestStatusUpdate,
    tariffs: NegotiatedClientTariffs,
  ): Promise<WasteRequest>;
  setManualTrips(id: string, trips: number): Promise<void>;
  setAxleConfiguration(
    id: string,
    axleConfigurationId: string,
    tripsCount: number,
  ): Promise<void>;
  assignTariffs(
    id: string,
    items: WasteRequestItemTariffAssignment[],
    transport: WasteRequestTransportTariffAssignment | null,
  ): Promise<void>;
}
