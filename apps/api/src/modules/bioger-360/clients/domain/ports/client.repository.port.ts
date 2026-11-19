import type {
  ClientCreditStudyStatus,
  CreateClient,
  UpdateClient,
} from '@repo/shared';
import type { Client } from '../entities/client.entity';
import type { ClientStatusFilter } from '../entities/client-list-filter.entity';

export const CLIENT_REPOSITORY = Symbol('CLIENT_REPOSITORY');

export type ClientListQuery = {
  search?: string;
  limit?: number;
  offset?: number;
  status?: ClientStatusFilter[];
  ids?: string[];
  siesaVerified?: boolean;
};

export type ClientBasicInfo = {
  id: string;
  code: string;
  isActive: boolean;
  siesaVerified: boolean;
};

export type ClientPage = {
  items: Client[];
  total: number;
};

export type RecordCreditStudyData = {
  creditStudyStatus: ClientCreditStudyStatus;
  creditLimit: number | null;
  creditStudyReason: string | null;
  creditStudyAt: Date;
  creditStudyBy: string | null;
};

export type SetOverdueCarteraActionsData = {
  allowOverdueCarteraActions: boolean;
  overdueCarteraActionsReason: string;
  overdueCarteraActionsAt: Date;
  overdueCarteraActionsBy: string | null;
};

export type ClientPortalUser = {
  id: string;
  email: string;
};

export type ClientUpdateOptions = {
  siesaVerified?: boolean;
  portalUserId?: string;
};

export interface ClientRepositoryPort {
  create(
    organizationId: string,
    dto: CreateClient,
    options?: { siesaVerified?: boolean },
  ): Promise<Client>;
  findAll(organizationId: string, query: ClientListQuery): Promise<ClientPage>;
  findBasicInfo(organizationId: string): Promise<ClientBasicInfo[]>;
  findById(id: string): Promise<Client | null>;
  findNamesByIds(ids: string[]): Promise<Record<string, string>>;
  findByCode(organizationId: string, code: string): Promise<Client | null>;
  findByDocument(
    organizationId: string,
    document: string,
  ): Promise<Client | null>;
  findByDocumentNumber(
    organizationId: string,
    documentNumber: string,
  ): Promise<Client | null>;
  findByEmail(organizationId: string, email: string): Promise<Client | null>;
  findPortalUserByEmail(
    clientId: string,
    email: string,
  ): Promise<ClientPortalUser | null>;
  isUserEmailTaken(email: string, excludeUserId?: string): Promise<boolean>;
  update(
    id: string,
    dto: UpdateClient,
    options?: ClientUpdateOptions,
  ): Promise<Client>;
  recordCreditStudy(id: string, data: RecordCreditStudyData): Promise<Client>;
  setOverdueCarteraActions(
    id: string,
    data: SetOverdueCarteraActionsData,
  ): Promise<Client>;
  remove(id: string): Promise<Client>;
}
