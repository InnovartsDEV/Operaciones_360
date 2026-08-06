import type { CreateClient, UpdateClient } from '@repo/shared';
import type { Client } from '../entities/client.entity';

export const CLIENT_REPOSITORY = Symbol('CLIENT_REPOSITORY');

export type ClientListQuery = {
  // Free-text match against name and code.
  search?: string;
  // When omitted, returns every row (no take/skip).
  limit?: number;
  offset?: number;
};

export type ClientPage = {
  items: Client[];
  total: number;
};

export interface ClientRepositoryPort {
  create(organizationId: string, dto: CreateClient): Promise<Client>;
  findAll(organizationId: string, query: ClientListQuery): Promise<ClientPage>;
  findById(id: string): Promise<Client | null>;
  findByCode(organizationId: string, code: string): Promise<Client | null>;
  findByDocument(
    organizationId: string,
    document: string,
  ): Promise<Client | null>;
  findByDocumentNumber(
    organizationId: string,
    documentNumber: string,
  ): Promise<Client | null>;
  update(id: string, dto: UpdateClient): Promise<Client>;
  // Soft delete: sets deletedAt and returns the updated entity — rows are
  // never hard-deleted.
  remove(id: string): Promise<Client>;
}
