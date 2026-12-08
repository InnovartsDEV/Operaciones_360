import type { TariffStatus } from '@prisma/client';
import type {
  AssignClienteTarifaResiduo,
  CreateTarifaResiduo,
  SelectableTarifaResiduo,
  UpdateTarifaResiduo,
} from '@repo/shared';
import type {
  ClienteTarifaResiduoWithTarifa,
  TarifaResiduo,
} from '../entities/tarifa.entity';

export const TARIFA_RESIDUO_REPOSITORY = Symbol('TARIFA_RESIDUO_REPOSITORY');

export type TarifaListQuery = {
  search?: string;
  limit?: number;
  offset?: number;
};

export type TarifaResiduoPage = {
  items: TarifaResiduo[];
  total: number;
};

export type TarifaResiduoSelectableFilter = {
  wasteTypeId?: string;
  tratamientoId?: string | null;
};

export interface TarifaResiduoRepositoryPort {
  create(
    organizationId: string,
    dto: CreateTarifaResiduo,
  ): Promise<TarifaResiduo>;
  findAll(
    organizationId: string,
    query: TarifaListQuery,
  ): Promise<TarifaResiduoPage>;
  findById(id: string): Promise<TarifaResiduo | null>;
  findByName(
    organizationId: string,
    name: string,
  ): Promise<TarifaResiduo | null>;
  findByCombination(
    organizationId: string,
    wasteTypeId: string,
    tratamientoId: string | null,
    measurementUnitId: string,
  ): Promise<TarifaResiduo | null>;
  update(id: string, dto: UpdateTarifaResiduo): Promise<TarifaResiduo>;
  setStatus(id: string, status: TariffStatus): Promise<TarifaResiduo>;
  remove(id: string): Promise<TarifaResiduo>;

  findSelectable(
    organizationId: string,
    clientId: string | null,
    filter: TarifaResiduoSelectableFilter,
  ): Promise<SelectableTarifaResiduo[]>;

  listByClient(clientId: string): Promise<ClienteTarifaResiduoWithTarifa[]>;
  findAssignment(
    clientId: string,
    tarifaResiduoId: string,
  ): Promise<ClienteTarifaResiduoWithTarifa | null>;
  assignToClient(
    clientId: string,
    dto: AssignClienteTarifaResiduo,
  ): Promise<ClienteTarifaResiduoWithTarifa>;
  unassignFromClient(clientId: string, tarifaResiduoId: string): Promise<void>;
}
