import type { Prisma } from '@prisma/client';

export const ITEM_UNIT = 'ITEM_UNIT' as const;
export const VEHICLE_TYPE = 'VEHICLE_TYPE' as const;

export type ItemUnitFilter = {
  wasteTypeId?: string;
  tratamientoId?: string | null;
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
    ...(filter.tratamientoId
      ? { wasteDimension: { treatmentId: filter.tratamientoId } }
      : filter.tratamientoId === null
        ? { wasteDimension: { is: null } }
        : {}),
  };
}

type ItemUnitColumns = {
  itemTypeId: string | null;
  measurementUnitId: string | null;
  wasteDimension: { treatmentId: string } | null;
};

export type AsItemUnit<T extends ItemUnitColumns> = Omit<
  T,
  'itemTypeId' | 'measurementUnitId' | 'wasteDimension'
> & {
  wasteTypeId: string;
  tratamientoId: string | null;
  measurementUnitId: string;
};

export function asItemUnit<T extends ItemUnitColumns>(row: T): AsItemUnit<T> {
  const { itemTypeId, measurementUnitId, wasteDimension, ...rest } = row;
  return {
    ...rest,
    wasteTypeId: itemTypeId ?? '',
    tratamientoId: wasteDimension?.treatmentId ?? null,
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
