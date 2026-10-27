import type {
  CreateWasteType,
  UpdateWasteType,
  WasteTypeListQuery,
} from '@repo/shared';
import type { WasteTypeEntity } from '../entities/waste-type.entity';

export type WasteTypePage = { items: WasteTypeEntity[]; total: number };

export const WASTE_TYPE_REPOSITORY = Symbol('WASTE_TYPE_REPOSITORY');

export interface WasteTypeRepositoryPort {
  create(
    organizationId: string,
    dto: CreateWasteType,
  ): Promise<WasteTypeEntity>;
  findPage(
    organizationId: string,
    query: WasteTypeListQuery,
  ): Promise<WasteTypePage>;
  findById(id: string): Promise<WasteTypeEntity | null>;
  findManyByIds(
    organizationId: string,
    ids: string[],
  ): Promise<WasteTypeEntity[]>;
  findByCode(
    organizationId: string,
    code: string,
  ): Promise<WasteTypeEntity | null>;
  update(id: string, dto: UpdateWasteType): Promise<WasteTypeEntity>;
  remove(id: string): Promise<WasteTypeEntity>;
  isMeasurementUnit(
    organizationId: string,
    parameterId: string,
  ): Promise<boolean>;
  findKgUnitId(organizationId: string): Promise<string | null>;
  countReferences(id: string): Promise<number>;
}
