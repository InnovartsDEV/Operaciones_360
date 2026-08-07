import type { TariffStatus } from '@prisma/client';
import type {
  AssignClientTariff,
  CreateTariff,
  SelectableTariff,
  UpdateTariff,
} from '@repo/shared';
import type { ClientTariffAssignment, Tariff } from '../entities/tariff.entity';

export const TARIFF_REPOSITORY = Symbol('TARIFF_REPOSITORY');

export type TariffListQuery = {
  // Free-text match against name.
  search?: string;
  // When omitted, returns every row (no take/skip).
  limit?: number;
  offset?: number;
};

export type TariffPage = {
  items: Tariff[];
  total: number;
};

export interface TariffRepositoryPort {
  create(organizationId: string, dto: CreateTariff): Promise<Tariff>;
  findAll(organizationId: string, query: TariffListQuery): Promise<TariffPage>;
  findById(id: string): Promise<Tariff | null>;
  findByName(organizationId: string, name: string): Promise<Tariff | null>;
  update(id: string, dto: UpdateTariff): Promise<Tariff>;
  setStatus(id: string, status: TariffStatus): Promise<Tariff>;
  // Soft delete: sets deletedAt and returns the updated entity — rows are
  // never hard-deleted.
  remove(id: string): Promise<Tariff>;

  // The only method the waste-requests module consumes: resolves the
  // tarifas a client (or an anonymous/new client) may pick from, with the
  // effective value already computed (negotiated vs. catalog).
  findSelectable(
    organizationId: string,
    clientId: string | null,
  ): Promise<SelectableTariff[]>;

  listByClient(clientId: string): Promise<ClientTariffAssignment[]>;
  findAssignment(
    clientId: string,
    tariffId: string,
  ): Promise<ClientTariffAssignment | null>;
  assignToClient(
    clientId: string,
    dto: AssignClientTariff,
  ): Promise<ClientTariffAssignment>;
  unassignFromClient(clientId: string, tariffId: string): Promise<void>;
}
