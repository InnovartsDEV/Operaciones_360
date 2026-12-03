import type { Prisma } from '@prisma/client';

export const ORDER_PICKUP_SELECT = {
  where: { kind: 'PICKUP' },
  orderBy: { position: 'asc' },
  take: 1,
  select: {
    address: true,
    department: true,
    city: true,
    lat: true,
    lng: true,
    frequencyId: true,
    startDate: true,
    weekdays: true,
  },
} satisfies Prisma.Order$stopsArgs;

export type OrderPickupRow = {
  address: string | null;
  department: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
  frequencyId: string | null;
  startDate: Date | null;
  weekdays: string[];
};

export type OrderPickupFields = {
  pickupAddress: string | null;
  pickupDepartment: string | null;
  pickupCity: string | null;
  pickupLat: number | null;
  pickupLng: number | null;
  pickupFrequencyId: string | null;
  pickupStartDate: Date | null;
  pickupWeekdays: string[];
};

export function orderPickupFields(
  stops: readonly OrderPickupRow[] | undefined,
): OrderPickupFields {
  const pickup = stops?.[0];
  return {
    pickupAddress: pickup?.address ?? null,
    pickupDepartment: pickup?.department ?? null,
    pickupCity: pickup?.city ?? null,
    pickupLat: pickup?.lat ?? null,
    pickupLng: pickup?.lng ?? null,
    pickupFrequencyId: pickup?.frequencyId ?? null,
    pickupStartDate: pickup?.startDate ?? null,
    pickupWeekdays: pickup?.weekdays ?? [],
  };
}

export function createOrderPickup(
  input: Partial<OrderPickupFields>,
): Prisma.OrderStopCreateNestedManyWithoutOrderInput | undefined {
  const lat = input.pickupLat ?? null;
  const lng = input.pickupLng ?? null;
  const hasCoordinates = lat !== null && lng !== null;
  const pickup: OrderPickupRow = {
    address: input.pickupAddress ?? null,
    department: input.pickupDepartment ?? null,
    city: input.pickupCity ?? null,
    lat: hasCoordinates ? lat : null,
    lng: hasCoordinates ? lng : null,
    frequencyId: input.pickupFrequencyId ?? null,
    startDate: input.pickupStartDate ?? null,
    weekdays: input.pickupWeekdays ?? [],
  };
  const { weekdays, ...rest } = pickup;
  const hasData =
    weekdays.length > 0 || Object.values(rest).some((value) => value !== null);
  return hasData
    ? { create: { position: 1, kind: 'PICKUP', ...pickup } }
    : undefined;
}
