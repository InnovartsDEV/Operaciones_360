import type { WasteRequestChannel, WasteRequestStatus } from '@prisma/client';
import type { CreateWasteRequest } from '@repo/shared';
import type { WasteRequest } from '../entities/waste-request.entity';

export const WASTE_REQUEST_REPOSITORY = Symbol('WASTE_REQUEST_REPOSITORY');

export type WasteRequestListQuery = {
  status?: WasteRequestStatus;
  search?: string;
  limit: number;
  offset: number;
};

export type WasteRequestPage = {
  items: WasteRequest[];
  total: number;
};

// Folio is assigned inside the repository transaction — never part of the payload.
export type WasteRequestToCreate = CreateWasteRequest & {
  channel: WasteRequestChannel;
  status: WasteRequestStatus;
  clientId: string | null;
  tariffValue: number | null;
  carteraHasOverdue: boolean | null;
  carteraCheckedAt: Date | null;
  draftId?: string | null;
};

export type WasteRequestStatusUpdate = {
  status: WasteRequestStatus;
  statusReason: string | null;
  statusChangedAt: Date;
  statusChangedBy: string | null;
  // Only set by revalidateClient — omitted (not just falsy) by the regular
  // manual changeStatus() call sites, so the repository can tell "don't
  // touch these" apart from "clear them".
  clientId?: string | null;
  carteraHasOverdue?: boolean | null;
  carteraCheckedAt?: Date | null;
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
  // Soft delete: sets deletedAt, same convention as ClientRepositoryPort.remove.
  remove(id: string): Promise<WasteRequest>;
}
