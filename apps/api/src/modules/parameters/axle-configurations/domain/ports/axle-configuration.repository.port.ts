import type {
  AxleConfiguration,
  CreateAxleConfiguration,
  UpdateAxleConfiguration,
} from '@repo/shared';

export type AxleConfigurationPage = {
  items: AxleConfiguration[];
  total: number;
};

export type AxleConfigurationListFilters = {
  vehicleTypeId?: string;
  active?: boolean;
  search?: string;
  sort: 'designacion' | 'createdAt';
  limit: number;
  offset: number;
};

export const AXLE_CONFIGURATION_REPOSITORY = Symbol(
  'AXLE_CONFIGURATION_REPOSITORY',
);

export interface AxleConfigurationRepositoryPort {
  create(
    organizationId: string,
    dto: CreateAxleConfiguration,
  ): Promise<AxleConfiguration>;
  findPage(
    organizationId: string,
    filters: AxleConfigurationListFilters,
  ): Promise<AxleConfigurationPage>;
  findById(
    organizationId: string,
    id: string,
  ): Promise<AxleConfiguration | null>;
  findByIds(
    organizationId: string,
    ids: string[],
  ): Promise<AxleConfiguration[]>;
  findActive(
    organizationId: string,
    vehicleTypeId?: string,
  ): Promise<AxleConfiguration[]>;
  findByDesignacion(
    vehicleTypeId: string,
    designacion: string,
  ): Promise<AxleConfiguration | null>;
  update(id: string, dto: UpdateAxleConfiguration): Promise<AxleConfiguration>;
  setActive(id: string, active: boolean): Promise<AxleConfiguration>;
  remove(id: string): Promise<AxleConfiguration>;
  isVehicleType(organizationId: string, parameterId: string): Promise<boolean>;
  countReferences(id: string): Promise<number>;
}
