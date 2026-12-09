import type { Prisma } from '@prisma/client';

export const ITEM_UNIT = 'ITEM_UNIT' as const;
export const VEHICLE_TYPE = 'VEHICLE_TYPE' as const;

export type ItemUnitFilter = {
  wasteTypeId?: string;
  measurementUnitId?: string;
};

export function itemUnitWhere(
  filter: ItemUnitFilter = {},
): Prisma.TariffWhereInput {
  return {
    basis: ITEM_UNIT,
    ...(filter.wasteTypeId ? { itemTypeId: filter.wasteTypeId } : {}),
    ...(filter.measurementUnitId
      ? { measurementUnitId: filter.measurementUnitId }
      : {}),
  };
}

type ItemUnitColumns = {
  itemTypeId: string | null;
  measurementUnitId: string | null;
};

export type AsItemUnit<T extends ItemUnitColumns> = Omit<
  T,
  'itemTypeId' | 'measurementUnitId'
> & {
  wasteTypeId: string;
  tratamientoId: string | null;
  measurementUnitId: string;
};

export function asItemUnit<T extends ItemUnitColumns>(
  row: T,
  tratamientoId: string | null,
): AsItemUnit<T> {
  const { itemTypeId, measurementUnitId, ...rest } = row;
  return {
    ...rest,
    wasteTypeId: itemTypeId ?? '',
    tratamientoId,
    measurementUnitId: measurementUnitId ?? '',
  };
}

export type AsVehicleType<T extends { vehicleTypeId: string | null }> = Omit<
  T,
  'vehicleTypeId'
> & { vehicleTypeId: string };

export function asVehicleType<T extends { vehicleTypeId: string | null }>(
  row: T,
): AsVehicleType<T> {
  return { ...row, vehicleTypeId: row.vehicleTypeId ?? '' };
}
