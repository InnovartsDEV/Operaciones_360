import type { Prisma } from '@prisma/client';

export const ENTRY_WASTE_SELECT = {
  generatorId: true,
  generatorName: true,
  generatorDocument: true,
  originId: true,
  treatmentId: true,
  disposalSiteId: true,
  manifestNumber: true,
} satisfies Prisma.WeighingEntryWasteSelect;

export const WITH_ENTRY_WASTE = {
  wasteProfile: { select: ENTRY_WASTE_SELECT },
} satisfies Prisma.WeighingEntryInclude;

export type EntryWasteFields = {
  generatorId: string | null;
  generatorName: string;
  generatorDocument: string | null;
  originId: string | null;
  treatmentId: string;
  disposalSiteId: string | null;
  manifestNumber: string | null;
};

const NO_ENTRY_WASTE: EntryWasteFields = {
  generatorId: null,
  generatorName: '',
  generatorDocument: null,
  originId: null,
  treatmentId: '',
  disposalSiteId: null,
  manifestNumber: null,
};

export function withEntryWaste<
  T extends { wasteProfile: EntryWasteFields | null },
>(row: T): Omit<T, 'wasteProfile'> & EntryWasteFields {
  const { wasteProfile, ...rest } = row;
  return { ...rest, ...(wasteProfile ?? NO_ENTRY_WASTE) };
}

export function entryWasteCreate(
  weighingEntryId: string,
  fields: EntryWasteFields,
): Prisma.WeighingEntryWasteCreateManyInput {
  return { weighingEntryId, ...fields };
}
