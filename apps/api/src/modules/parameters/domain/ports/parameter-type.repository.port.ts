import type { CreateParameterType, UpdateParameterType } from '@repo/shared';
import type { ParameterType } from '../entities/parameter-type.entity';

export const PARAMETER_TYPE_REPOSITORY = Symbol('PARAMETER_TYPE_REPOSITORY');

export interface ParameterTypeRepositoryPort {
  create(
    organizationId: string,
    dto: CreateParameterType,
  ): Promise<ParameterType>;
  findAll(organizationId: string): Promise<ParameterType[]>;
  findById(id: string): Promise<ParameterType | null>;
  findByCode(
    organizationId: string,
    code: string,
  ): Promise<ParameterType | null>;
  update(id: string, dto: UpdateParameterType): Promise<ParameterType>;
  // Soft delete: sets deletedAt and returns the updated entity — rows are
  // never hard-deleted.
  remove(id: string): Promise<ParameterType>;
}
