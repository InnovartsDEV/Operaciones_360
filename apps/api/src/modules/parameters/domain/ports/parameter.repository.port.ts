import type { CreateParameter, UpdateParameter } from '@repo/shared';
import type { Parameter } from '../entities/parameter.entity';

export const PARAMETER_REPOSITORY = Symbol('PARAMETER_REPOSITORY');

export interface ParameterRepositoryPort {
  create(organizationId: string, dto: CreateParameter): Promise<Parameter>;
  findAll(
    organizationId: string,
    parameterTypeId?: string,
  ): Promise<Parameter[]>;
  findById(id: string): Promise<Parameter | null>;
  findByCode(
    organizationId: string,
    parameterTypeId: string,
    code: string,
  ): Promise<Parameter | null>;
  update(id: string, dto: UpdateParameter): Promise<Parameter>;
  // Soft delete: sets deletedAt and returns the updated entity — rows are
  // never hard-deleted.
  remove(id: string): Promise<Parameter>;
}
