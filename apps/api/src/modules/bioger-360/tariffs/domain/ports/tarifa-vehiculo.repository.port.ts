import type { TariffStatus } from '@prisma/client';
import type {
  AssignClienteTarifaVehiculo,
  CreateTarifaVehiculo,
  SelectableTarifaVehiculo,
  UpdateTarifaVehiculo,
} from '@repo/shared';
import type {
  ClienteTarifaVehiculoWithTarifa,
  TarifaVehiculo,
} from '../entities/tarifa.entity';
import type { TarifaListQuery } from './tarifa-residuo.repository.port';

export const TARIFA_VEHICULO_REPOSITORY = Symbol('TARIFA_VEHICULO_REPOSITORY');

export type TarifaVehiculoPage = {
  items: TarifaVehiculo[];
  total: number;
};

export type TarifaVehiculoSelectableFilter = {
  vehicleTypeId?: string;
};

export interface TarifaVehiculoRepositoryPort {
  create(
    organizationId: string,
    dto: CreateTarifaVehiculo,
  ): Promise<TarifaVehiculo>;
  findAll(
    organizationId: string,
    query: TarifaListQuery,
  ): Promise<TarifaVehiculoPage>;
  findById(id: string): Promise<TarifaVehiculo | null>;
  findByName(
    organizationId: string,
    name: string,
  ): Promise<TarifaVehiculo | null>;
  findByVehicleType(
    organizationId: string,
    vehicleTypeId: string,
  ): Promise<TarifaVehiculo | null>;
  update(id: string, dto: UpdateTarifaVehiculo): Promise<TarifaVehiculo>;
  setStatus(id: string, status: TariffStatus): Promise<TarifaVehiculo>;
  remove(id: string): Promise<TarifaVehiculo>;

  findSelectable(
    organizationId: string,
    clientId: string | null,
    filter: TarifaVehiculoSelectableFilter,
  ): Promise<SelectableTarifaVehiculo[]>;

  listByClient(clientId: string): Promise<ClienteTarifaVehiculoWithTarifa[]>;
  findAssignment(
    clientId: string,
    tarifaVehiculoId: string,
  ): Promise<ClienteTarifaVehiculoWithTarifa | null>;
  assignToClient(
    clientId: string,
    dto: AssignClienteTarifaVehiculo,
  ): Promise<ClienteTarifaVehiculoWithTarifa>;
  unassignFromClient(clientId: string, tarifaVehiculoId: string): Promise<void>;
}
