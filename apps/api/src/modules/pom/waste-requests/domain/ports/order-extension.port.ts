import type { Prisma } from '@prisma/client';
import type { GeneratorRef } from '@repo/shared';

export const ORDER_EXTENSION = Symbol('ORDER_EXTENSION');

export type OrderExtensionInput = {
  isPublicUtility?: boolean;
  nuapCode?: string | null;
  contractType?: string | null;
  generatorIds: readonly string[];
};

export type OrderLineExtensionInput = {
  treatmentId?: string | null;
  disposalSiteId?: string | null;
};

export type OrderExtensionFields = {
  isPublicUtility: boolean;
  nuapCode: string | null;
  contractType: string | null;
  generators: GeneratorRef[];
};

export type OrderLineExtensionFields = {
  treatmentId: string | null;
  disposalSiteId: string | null;
  treatment: { id: string; name: string; active: boolean } | null;
};

export interface OrderExtensionPort {
  readonly orderInclude: Prisma.OrderInclude;
  readonly lineInclude: Prisma.OrderLineInclude;
  readonly orderKeys: readonly string[];
  readonly lineKeys: readonly string[];
  orderCreate(
    input: OrderExtensionInput,
  ): Partial<Prisma.OrderUncheckedCreateInput>;
  orderUpdate(
    input: OrderExtensionInput,
  ): Partial<Prisma.OrderUncheckedUpdateInput>;
  lineCreate(
    input: OrderLineExtensionInput,
  ): Partial<Prisma.OrderLineUncheckedCreateWithoutWasteRequestInput>;
  lineUpdate(
    input: Required<OrderLineExtensionInput>,
  ): Partial<Prisma.OrderLineUncheckedUpdateInput>;
  clearOrder(tx: Prisma.TransactionClient, orderId: string): Promise<void>;
  lineWhereTreatment(treatmentId: string): Prisma.OrderLineWhereInput;
  orderFields(row: object): OrderExtensionFields;
  lineFields(row: object): OrderLineExtensionFields;
}
