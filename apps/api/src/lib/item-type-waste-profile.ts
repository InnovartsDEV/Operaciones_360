import type { Prisma } from '@prisma/client';

export const WASTE_PROFILE_SELECT = {
  respelCode: true,
  hazardous: true,
  ordinary: true,
} satisfies Prisma.ItemTypeWasteProfileSelect;

export const WITH_WASTE_PROFILE = {
  wasteProfile: { select: WASTE_PROFILE_SELECT },
} satisfies Prisma.ItemTypeInclude;

export type WasteProfileRow = {
  respelCode: string | null;
  hazardous: boolean;
  ordinary: boolean;
} | null;

export type WasteFlags = {
  codigoRespel: string | null;
  peligroso: boolean;
  ordinario: boolean;
};

export type WasteFlagsInput = {
  codigoRespel?: string | null;
  peligroso?: boolean;
  ordinario?: boolean;
};

export function wasteFlags(profile: WasteProfileRow | undefined): WasteFlags {
  return {
    codigoRespel: profile?.respelCode ?? null,
    peligroso: profile?.hazardous ?? false,
    ordinario: profile?.ordinary ?? false,
  };
}

export function withWasteFlags<T extends { wasteProfile?: WasteProfileRow }>(
  row: T,
): Omit<T, 'wasteProfile'> & WasteFlags {
  const { wasteProfile, ...rest } = row;
  return { ...rest, ...wasteFlags(wasteProfile) };
}

function hasWasteData(input: WasteFlagsInput): boolean {
  return (
    (input.codigoRespel !== undefined && input.codigoRespel !== null) ||
    input.peligroso === true ||
    input.ordinario === true
  );
}

function profileFields(input: WasteFlagsInput) {
  return {
    ...(input.codigoRespel !== undefined
      ? { respelCode: input.codigoRespel }
      : {}),
    ...(input.peligroso !== undefined ? { hazardous: input.peligroso } : {}),
    ...(input.ordinario !== undefined ? { ordinary: input.ordinario } : {}),
  };
}

export function createWasteProfile(
  input: WasteFlagsInput,
): Prisma.ItemTypeWasteProfileCreateNestedOneWithoutItemTypeInput | undefined {
  return hasWasteData(input) ? { create: profileFields(input) } : undefined;
}

export function updateWasteProfile(
  input: WasteFlagsInput,
  hasProfile: boolean,
): Prisma.ItemTypeWasteProfileUpdateOneWithoutItemTypeNestedInput | undefined {
  const fields = profileFields(input);
  if (Object.keys(fields).length === 0) return undefined;
  if (hasProfile) return { update: fields };
  return hasWasteData(input) ? { create: fields } : undefined;
}
