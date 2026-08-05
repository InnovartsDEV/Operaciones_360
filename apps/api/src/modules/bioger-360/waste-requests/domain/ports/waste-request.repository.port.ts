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

export type WasteRequestToCreate = CreateWasteRequest & {
  folio: string;
  channel: WasteRequestChannel;
  status: WasteRequestStatus;
  clientId: string | null;
  carteraHasOverdue: boolean | null;
  carteraCheckedAt: Date | null;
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
}
