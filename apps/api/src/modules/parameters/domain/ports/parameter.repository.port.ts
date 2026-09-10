import type { CreateParameter, UpdateParameter } from '@repo/shared';
import type { Parameter } from '../entities/parameter.entity';

export const PARAMETER_REPOSITORY = Symbol('PARAMETER_REPOSITORY');

export type ParameterListQuery = {
  parameterTypeId: string;
  limit?: number;
  offset?: number;
};

export type ParameterPage = {
  items: Parameter[];
  total: number;
};

export interface ParameterRepositoryPort {
  create(organizationId: string, dto: CreateParameter): Promise<Parameter>;
  findAll(
    organizationId: string,
    parameterTypeId?: string,
  ): Promise<Parameter[]>;
  findAllPage(
    organizationId: string,
    query: ParameterListQuery,
  ): Promise<ParameterPage>;
  findAllByTypeIds(
    organizationId: string,
    parameterTypeIds: string[],
  ): Promise<Parameter[]>;
  findById(id: string): Promise<Parameter | null>;
  findByCode(
    organizationId: string,
    parameterTypeId: string,
    code: string,
  ): Promise<Parameter | null>;
  update(id: string, dto: UpdateParameter): Promise<Parameter>;
  remove(id: string): Promise<Parameter>;
}
