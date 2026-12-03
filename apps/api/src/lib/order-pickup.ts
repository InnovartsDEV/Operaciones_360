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
  const pickup = pickupStopData(input);
  return pickup ? { create: pickup } : undefined;
}

function pickupStopData(
  input: Partial<OrderPickupFields>,
): Prisma.OrderStopCreateWithoutOrderInput | null {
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
  return hasData ? { position: 1, kind: 'PICKUP', ...pickup } : null;
}

export const ORDER_STOPS_SELECT = {
  orderBy: { position: 'asc' },
  select: {
    kind: true,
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

export type OrderStopRow = OrderPickupRow & { kind: string };

export type OrderDropoffFields = {
  dropoffAddress: string | null;
  dropoffDepartment: string | null;
  dropoffCity: string | null;
  dropoffLat: number | null;
  dropoffLng: number | null;
};

export function orderStopsFields(
  stops: readonly OrderStopRow[] | undefined,
): OrderPickupFields & OrderDropoffFields {
  const pickups = (stops ?? []).filter((stop) => stop.kind === 'PICKUP');
  const dropoff = (stops ?? []).find((stop) => stop.kind === 'DELIVERY');
  return {
    ...orderPickupFields(pickups),
    dropoffAddress: dropoff?.address ?? null,
    dropoffDepartment: dropoff?.department ?? null,
    dropoffCity: dropoff?.city ?? null,
    dropoffLat: dropoff?.lat ?? null,
    dropoffLng: dropoff?.lng ?? null,
  };
}

export function createOrderStops(
  input: Partial<OrderPickupFields> & Partial<OrderDropoffFields>,
): Prisma.OrderStopCreateNestedManyWithoutOrderInput | undefined {
  const pickup = pickupStopData(input);
  const lat = input.dropoffLat ?? null;
  const lng = input.dropoffLng ?? null;
  const hasCoordinates = lat !== null && lng !== null;
  const dropoff = {
    address: input.dropoffAddress ?? null,
    department: input.dropoffDepartment ?? null,
    city: input.dropoffCity ?? null,
    lat: hasCoordinates ? lat : null,
    lng: hasCoordinates ? lng : null,
  };
  const hasDropoff = Object.values(dropoff).some((value) => value !== null);
  const rows: Prisma.OrderStopCreateWithoutOrderInput[] = [
    ...(pickup ? [pickup] : []),
    ...(hasDropoff
      ? [{ position: pickup ? 2 : 1, kind: 'DELIVERY' as const, ...dropoff }]
      : []),
  ];
  return rows.length > 0 ? { create: rows } : undefined;
}
