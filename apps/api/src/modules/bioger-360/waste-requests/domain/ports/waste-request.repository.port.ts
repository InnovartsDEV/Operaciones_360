import type {
  WasteRequestChannel,
  WasteRequestClosureReason,
  WasteRequestStatus,
} from '@prisma/client';
import type { CreateWasteRequest } from '@repo/shared';
import type { WasteRequest } from '../entities/waste-request.entity';

export const WASTE_REQUEST_REPOSITORY = Symbol('WASTE_REQUEST_REPOSITORY');

export type WasteRequestClientStatus = 'NEW' | 'EXISTING';

export type WasteRequestListQuery = {
  status?: WasteRequestStatus;
  search?: string;
  clientId?: string;
  treatmentId?: string;
  wasteTypeId?: string;
  clientStatus?: WasteRequestClientStatus;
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
  tariffId: string | null;
  tariffValue: number | null;
  treatmentId: string | null;
  disposalSiteId: string | null;
};

export type WasteRequestToCreate = Omit<CreateWasteRequest, 'items'> & {
  channel: WasteRequestChannel;
  status: WasteRequestStatus;
  statusReason: string | null;
  clientId: string | null;
  tariffValue: number | null;
  items: WasteRequestItemToCreate[];
  carteraHasOverdue: boolean | null;
  carteraCheckedAt: Date | null;
  draftId?: string | null;
};

export type WasteRequestStatusUpdate = {
  status: WasteRequestStatus;
  statusReason: string | null;
  statusChangedAt: Date;
  statusChangedBy: string | null;
  clientId?: string | null;
  carteraHasOverdue?: boolean | null;
  carteraCheckedAt?: Date | null;
  pendienteDeProgramacion?: boolean;
  closureReason?: WasteRequestClosureReason | null;
  quotedValue?: number | null;
  quoteObservations?: string | null;
  scheduledVehicleId?: string | null;
  scheduledDriverName?: string | null;
  scheduledPickupDate?: Date | null;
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
  updateStatus(
    id: string,
    data: WasteRequestStatusUpdate,
  ): Promise<WasteRequest>;
  findForClientPortal(
    accounts: ClientPortalOwnership[],
  ): Promise<WasteRequest[]>;
  remove(id: string): Promise<WasteRequest>;
}
