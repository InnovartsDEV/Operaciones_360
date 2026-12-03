import type { Prisma } from '@prisma/client';

export const ORDER_TRANSPORT_SELECT = {
  vehicleTypeId: true,
  axleConfigurationId: true,
  manualTrips: true,
  tripsCount: true,
  tarifaVehiculoId: true,
  vehicleTariffValue: true,
  listVehicleTariffValue: true,
  transportValue: true,
} satisfies Prisma.OrderTransportSelect;

export type OrderTransportRow = {
  vehicleTypeId: string | null;
  axleConfigurationId: string | null;
  manualTrips: number | null;
  tripsCount: number | null;
  tarifaVehiculoId: string | null;
  vehicleTariffValue: Prisma.Decimal | null;
  listVehicleTariffValue: Prisma.Decimal | null;
  transportValue: Prisma.Decimal | null;
};

export type OrderTransportInput = {
  vehicleTypeId?: string | null;
  axleConfigurationId?: string | null;
  manualTrips?: number | null;
  tripsCount?: number | null;
  tarifaVehiculoId?: string | null;
  vehicleTariffValue?: number | null;
  listVehicleTariffValue?: number | null;
  transportValue?: number | null;
};

export function orderTransportFields(
  transport: OrderTransportRow | null | undefined,
): OrderTransportRow {
  return {
    vehicleTypeId: transport?.vehicleTypeId ?? null,
    axleConfigurationId: transport?.axleConfigurationId ?? null,
    manualTrips: transport?.manualTrips ?? null,
    tripsCount: transport?.tripsCount ?? null,
    tarifaVehiculoId: transport?.tarifaVehiculoId ?? null,
    vehicleTariffValue: transport?.vehicleTariffValue ?? null,
    listVehicleTariffValue: transport?.listVehicleTariffValue ?? null,
    transportValue: transport?.transportValue ?? null,
  };
}

function transportData(input: OrderTransportInput) {
  return {
    vehicleTypeId: input.vehicleTypeId ?? null,
    axleConfigurationId: input.axleConfigurationId ?? null,
    manualTrips: input.manualTrips ?? null,
    tripsCount: input.tripsCount ?? null,
    tarifaVehiculoId: input.tarifaVehiculoId ?? null,
    vehicleTariffValue: input.vehicleTariffValue ?? null,
    listVehicleTariffValue: input.listVehicleTariffValue ?? null,
    transportValue: input.transportValue ?? null,
  };
}

export function createOrderTransport(
  input: OrderTransportInput,
): Prisma.OrderTransportCreateNestedOneWithoutOrderInput | undefined {
  const data = transportData(input);
  return Object.values(data).some((value) => value !== null)
    ? { create: data }
    : undefined;
}

export function upsertOrderTransport(
  changes: OrderTransportInput,
): Prisma.OrderTransportUpdateOneWithoutOrderNestedInput {
  return { upsert: { create: transportData(changes), update: changes } };
}
