import type { Prisma } from '@prisma/client';

export const ORDER_CREDIT_CHECK_SELECT = {
  carteraHasOverdue: true,
  carteraCheckFailed: true,
  carteraCheckedAt: true,
  carteraOverdueApproved: true,
  creditStudyAuthorized: true,
} satisfies Prisma.OrderCreditCheckSelect;

export type OrderCreditCheckRow = {
  carteraHasOverdue: boolean | null;
  carteraCheckFailed: boolean | null;
  carteraCheckedAt: Date | null;
  carteraOverdueApproved: boolean;
  creditStudyAuthorized: boolean;
};

export type OrderCreditCheckChanges = {
  carteraHasOverdue?: boolean | null;
  carteraCheckFailed?: boolean | null;
  carteraCheckedAt?: Date | null;
  carteraOverdueApproved?: boolean;
  creditStudyAuthorized?: boolean;
};

export function orderCreditCheckFields(
  check: OrderCreditCheckRow | null | undefined,
): OrderCreditCheckRow {
  return {
    carteraHasOverdue: check?.carteraHasOverdue ?? null,
    carteraCheckFailed: check?.carteraCheckFailed ?? null,
    carteraCheckedAt: check?.carteraCheckedAt ?? null,
    carteraOverdueApproved: check?.carteraOverdueApproved ?? false,
    creditStudyAuthorized: check?.creditStudyAuthorized ?? false,
  };
}

export function creditCheckChangesOf(
  changes: OrderCreditCheckChanges,
): OrderCreditCheckChanges {
  return Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  );
}

export function hasCreditCheckData(changes: OrderCreditCheckChanges): boolean {
  return (
    [
      changes.carteraHasOverdue,
      changes.carteraCheckFailed,
      changes.carteraCheckedAt,
    ].some((value) => value !== undefined && value !== null) ||
    changes.carteraOverdueApproved === true ||
    changes.creditStudyAuthorized === true
  );
}

export function createOrderCreditCheck(
  changes: OrderCreditCheckChanges,
): Prisma.OrderCreditCheckCreateNestedOneWithoutOrderInput | undefined {
  const data = creditCheckChangesOf(changes);
  return hasCreditCheckData(data) ? { create: data } : undefined;
}

export async function writeOrderCreditCheck(
  client: Prisma.TransactionClient,
  orderId: string,
  changes: OrderCreditCheckChanges,
): Promise<{
  creditCheck?: Prisma.OrderCreditCheckUpdateOneWithoutOrderNestedInput;
}> {
  const data = creditCheckChangesOf(changes);
  if (Object.keys(data).length === 0) return {};
  if (hasCreditCheckData(data)) {
    return { creditCheck: { upsert: { create: data, update: data } } };
  }
  await client.orderCreditCheck.updateMany({ where: { orderId }, data });
  return {};
}
