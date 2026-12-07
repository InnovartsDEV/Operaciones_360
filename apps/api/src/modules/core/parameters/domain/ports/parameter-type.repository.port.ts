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
  remove(id: string): Promise<ParameterType>;
}
