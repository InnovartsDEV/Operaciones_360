import type { Prisma } from '@prisma/client';
import {
  asItemUnit,
  itemUnitWhere,
  type AsItemUnit,
  type ItemUnitFilter,
} from '../../../lib/tariff-rows';

type WasteItemUnitColumns = {
  itemTypeId: string | null;
  measurementUnitId: string | null;
  wasteDimension: { treatmentId: string } | null;
};

export function asWasteItemUnit<T extends WasteItemUnitColumns>(
  row: T,
): AsItemUnit<Omit<T, 'wasteDimension'>> {
  const { wasteDimension, ...rest } = row;
  return asItemUnit(rest, wasteDimension?.treatmentId ?? null);
}

export function wasteItemUnitWhere(
  filter: ItemUnitFilter & { tratamientoId?: string | null } = {},
): Prisma.TariffWhereInput {
  const { tratamientoId, ...item } = filter;
  return {
    ...itemUnitWhere(item),
    ...(tratamientoId
      ? { wasteDimension: { treatmentId: tratamientoId } }
      : tratamientoId === null
        ? { wasteDimension: { is: null } }
        : {}),
  };
}
