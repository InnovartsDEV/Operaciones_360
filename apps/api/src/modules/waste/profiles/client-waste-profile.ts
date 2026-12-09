import type { Prisma } from '@prisma/client';

export const CLIENT_WASTE_PROFILE_SELECT = {
  isHospital: true,
  isShip: true,
  domiciliary: true,
  environmentalAuthorityNum: true,
  isRouteSheet: true,
  validationType: true,
} satisfies Prisma.ClientWasteProfileSelect;

export const WITH_CLIENT_WASTE_PROFILE = {
  wasteProfile: { select: CLIENT_WASTE_PROFILE_SELECT },
} satisfies Prisma.ClientInclude;

export type ClientWasteFields = {
  isHospital: boolean;
  isShip: boolean;
  domiciliary: boolean;
  environmentalAuthorityNum: string | null;
  isRouteSheet: boolean;
  validationType: number;
};

export type ClientWasteFieldsInput = Partial<{
  isHospital: boolean;
  isShip: boolean;
  domiciliary: boolean;
  environmentalAuthorityNum: string | null;
  isRouteSheet: boolean;
  validationType: number;
}>;

const DEFAULTS: ClientWasteFields = {
  isHospital: false,
  isShip: false,
  domiciliary: false,
  environmentalAuthorityNum: null,
  isRouteSheet: false,
  validationType: 1,
};

const FIELDS = Object.keys(DEFAULTS) as (keyof ClientWasteFields)[];

export function clientWasteFields(
  profile: ClientWasteFields | null | undefined,
): ClientWasteFields {
  return profile ? { ...profile } : { ...DEFAULTS };
}

export function withClientWasteFields<
  T extends { wasteProfile?: ClientWasteFields | null },
>(row: T): Omit<T, 'wasteProfile'> & ClientWasteFields {
  const { wasteProfile, ...rest } = row;
  return { ...rest, ...clientWasteFields(wasteProfile) };
}

function profileFields(input: ClientWasteFieldsInput): ClientWasteFieldsInput {
  const fields: ClientWasteFieldsInput = {};
  for (const key of FIELDS) {
    if (input[key] !== undefined) Object.assign(fields, { [key]: input[key] });
  }
  return fields;
}

function hasWasteData(input: ClientWasteFieldsInput): boolean {
  return FIELDS.some(
    (key) => input[key] !== undefined && input[key] !== DEFAULTS[key],
  );
}

export function createClientWasteProfile(
  input: ClientWasteFieldsInput,
): Prisma.ClientWasteProfileCreateNestedOneWithoutClientInput | undefined {
  return hasWasteData(input) ? { create: profileFields(input) } : undefined;
}

export function updateClientWasteProfile(
  input: ClientWasteFieldsInput,
  hasProfile: boolean,
): Prisma.ClientWasteProfileUpdateOneWithoutClientNestedInput | undefined {
  const fields = profileFields(input);
  if (Object.keys(fields).length === 0) return undefined;
  if (hasProfile) return { update: fields };
  return hasWasteData(input) ? { create: fields } : undefined;
}
