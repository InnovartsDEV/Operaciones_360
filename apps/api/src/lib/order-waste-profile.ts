import type { Prisma } from '@prisma/client';

export const ORDER_WASTE_SELECT = {
  isPublicUtility: true,
  nuapCode: true,
  contractType: true,
} satisfies Prisma.OrderWasteSelect;

export const ORDER_LINE_WASTE_SELECT = {
  treatmentId: true,
  disposalSiteId: true,
  treatment: { select: { id: true, name: true, active: true } },
} satisfies Prisma.OrderLineWasteSelect;

export type OrderWasteFields = {
  isPublicUtility: boolean;
  nuapCode: string | null;
  contractType: string | null;
};

export type OrderLineWasteFields = {
  treatmentId: string | null;
  disposalSiteId: string | null;
};

export type OrderLineWasteRow =
  | (OrderLineWasteFields & {
      treatment: { id: string; name: string; active: boolean } | null;
    })
  | null;

export function orderWasteFields(
  profile: OrderWasteFields | null | undefined,
): OrderWasteFields {
  return {
    isPublicUtility: profile?.isPublicUtility ?? false,
    nuapCode: profile?.nuapCode ?? null,
    contractType: profile?.contractType ?? null,
  };
}

export function orderLineWasteFields(profile: OrderLineWasteRow | undefined) {
  return {
    treatmentId: profile?.treatmentId ?? null,
    disposalSiteId: profile?.disposalSiteId ?? null,
    treatment: profile?.treatment ?? null,
  };
}

export function createOrderWaste(
  input: Partial<OrderWasteFields>,
): Prisma.OrderWasteCreateNestedOneWithoutOrderInput | undefined {
  const fields = orderWasteFields({
    isPublicUtility: input.isPublicUtility ?? false,
    nuapCode: input.nuapCode ?? null,
    contractType: input.contractType ?? null,
  });
  const hasData =
    fields.isPublicUtility ||
    fields.nuapCode !== null ||
    fields.contractType !== null;
  return hasData ? { create: fields } : undefined;
}

export function createOrderLineWaste(
  input: Partial<OrderLineWasteFields>,
): Prisma.OrderLineWasteCreateNestedOneWithoutOrderLineInput | undefined {
  const treatmentId = input.treatmentId ?? null;
  const disposalSiteId = input.disposalSiteId ?? null;
  return treatmentId || disposalSiteId
    ? { create: { treatmentId, disposalSiteId } }
    : undefined;
}
