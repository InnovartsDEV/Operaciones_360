import type { Prisma } from '@prisma/client';
import type { WasteTypeEntity } from '../entities/waste-type.entity';

export const ITEM_EXTENSION = Symbol('ITEM_EXTENSION');

export type ItemExtensionFields = Pick<
  WasteTypeEntity,
  'codigoRespel' | 'peligroso' | 'ordinario'
>;

export type ItemExtensionInput = Partial<ItemExtensionFields>;

export interface ItemExtensionPort {
  readonly include: Prisma.ItemTypeInclude;
  readonly keys: readonly string[];
  create(
    input: ItemExtensionInput,
  ): Partial<Prisma.ItemTypeUncheckedCreateInput>;
  update(
    db: Prisma.TransactionClient,
    itemTypeId: string,
    input: ItemExtensionInput,
  ): Promise<Partial<Prisma.ItemTypeUncheckedUpdateInput>>;
  fields(row: object): ItemExtensionFields;
  countReferences(
    db: Prisma.TransactionClient,
    itemTypeId: string,
  ): Promise<number>;
}
