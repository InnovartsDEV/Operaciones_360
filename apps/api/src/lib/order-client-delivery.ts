import type { Prisma } from '@prisma/client';

export const ORDER_CLIENT_DELIVERY_SELECT = {
  select: { deliveryDate: true },
} satisfies Prisma.Order$clientDeliveryArgs;

export const ORDER_CLIENT_DELIVERY_VEHICLES_SELECT = {
  orderBy: { position: 'asc' },
  select: { vehicleId: true, position: true, isPrincipal: true },
} satisfies Prisma.Order$clientDeliveryVehiclesArgs;

export type OrderClientDeliveryRow = { deliveryDate: Date };

export type OrderClientDeliveryVehicleRow = {
  vehicleId: string;
  position: number | null;
  isPrincipal: boolean;
};

export type OrderClientDeliveryFields = {
  deliveryVehicleIds: string[];
  deliveryPrincipalVehicleId: string | null;
  deliveryDate: Date | null;
};

export type OrderClientDeliveryInput = {
  vehicleIds: readonly string[];
  principalVehicleId: string | null;
  deliveryDate: Date | null;
};

export type OrderClientDeliveryChanges = {
  delivery?: OrderClientDeliveryInput | null;
  principalVehicleId?: string | null;
  deliveryDate?: Date | null;
};

type VehicleRowData = {
  vehicleId: string;
  position: number | null;
  isPrincipal: boolean;
};

export function orderClientDeliveryFields(
  delivery: OrderClientDeliveryRow | null | undefined,
  vehicles: readonly OrderClientDeliveryVehicleRow[] | null | undefined,
): OrderClientDeliveryFields {
  const rows = vehicles ?? [];
  return {
    deliveryVehicleIds: rows
      .filter((row) => row.position !== null)
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((row) => row.vehicleId),
    deliveryPrincipalVehicleId:
      rows.find((row) => row.isPrincipal)?.vehicleId ?? null,
    deliveryDate: delivery?.deliveryDate ?? null,
  };
}

export function clientDeliveryVehicleRows(
  input: OrderClientDeliveryInput,
): VehicleRowData[] {
  const ids = [...new Set(input.vehicleIds)];
  const rows: VehicleRowData[] = ids.map((vehicleId, index) => ({
    vehicleId,
    position: index + 1,
    isPrincipal: vehicleId === input.principalVehicleId,
  }));
  if (input.principalVehicleId && !ids.includes(input.principalVehicleId)) {
    rows.push({
      vehicleId: input.principalVehicleId,
      position: null,
      isPrincipal: true,
    });
  }
  return rows;
}

export function createOrderClientDelivery(
  input: OrderClientDeliveryInput | null | undefined,
): Pick<
  Prisma.OrderUncheckedCreateInput,
  'clientDelivery' | 'clientDeliveryVehicles'
> {
  if (!input) return {};
  const rows = clientDeliveryVehicleRows(input);
  return {
    ...(input.deliveryDate
      ? { clientDelivery: { create: { deliveryDate: input.deliveryDate } } }
      : {}),
    ...(rows.length > 0 ? { clientDeliveryVehicles: { create: rows } } : {}),
  };
}

async function writeDeliveryDate(
  client: Prisma.TransactionClient,
  orderId: string,
  deliveryDate: Date | null,
): Promise<Pick<Prisma.OrderUncheckedUpdateInput, 'clientDelivery'>> {
  if (deliveryDate) {
    return {
      clientDelivery: {
        upsert: { create: { deliveryDate }, update: { deliveryDate } },
      },
    };
  }
  await client.orderClientDelivery.deleteMany({ where: { orderId } });
  return {};
}

async function writePrincipal(
  client: Prisma.TransactionClient,
  orderId: string,
  vehicleId: string | null,
): Promise<Pick<Prisma.OrderUncheckedUpdateInput, 'clientDeliveryVehicles'>> {
  const others = vehicleId ? { vehicleId: { not: vehicleId } } : {};
  await client.orderClientDeliveryVehicle.deleteMany({
    where: { orderId, position: null, ...others },
  });
  await client.orderClientDeliveryVehicle.updateMany({
    where: { orderId, isPrincipal: true, ...others },
    data: { isPrincipal: false },
  });
  if (!vehicleId) return {};
  return {
    clientDeliveryVehicles: {
      upsert: {
        where: { orderId_vehicleId: { orderId, vehicleId } },
        create: { vehicleId, position: null, isPrincipal: true },
        update: { isPrincipal: true },
      },
    },
  };
}

export async function writeOrderClientDelivery(
  client: Prisma.TransactionClient,
  orderId: string,
  changes: OrderClientDeliveryChanges,
): Promise<
  Pick<
    Prisma.OrderUncheckedUpdateInput,
    'clientDelivery' | 'clientDeliveryVehicles'
  >
> {
  if (changes.delivery !== undefined) {
    const delivery = changes.delivery;
    const rows = delivery ? clientDeliveryVehicleRows(delivery) : [];
    return {
      ...(await writeDeliveryDate(
        client,
        orderId,
        delivery?.deliveryDate ?? null,
      )),
      clientDeliveryVehicles: {
        deleteMany: {},
        ...(rows.length > 0 ? { create: rows } : {}),
      },
    };
  }
  return {
    ...(changes.deliveryDate !== undefined
      ? await writeDeliveryDate(client, orderId, changes.deliveryDate)
      : {}),
    ...(changes.principalVehicleId !== undefined
      ? await writePrincipal(client, orderId, changes.principalVehicleId)
      : {}),
  };
}
