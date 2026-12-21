import type { Prisma } from '@prisma/client';
import type { ContractVehicle } from '@repo/shared';

export const ORDER_QUOTE_SELECT = {
  quotedValue: true,
  quoteVatRate: true,
  quoteVatValue: true,
  quoteObservations: true,
  quoteRespondedAt: true,
} satisfies Prisma.OrderQuoteSelect;

export const ORDER_CONTRACT_SELECT = {
  legalRepresentative: true,
  legalRepresentativeDocument: true,
  legalRepresentativeDocumentPlace: true,
  contractStartDate: true,
  contractEndDate: true,
  contractDurationMonths: true,
  vehicles: {
    orderBy: { position: 'asc' },
    select: {
      plate: true,
      vehicleType: true,
      driver: true,
      driverDocument: true,
      arl: true,
      nombres: true,
      apellidos: true,
      identificacion: true,
    },
  },
} satisfies Prisma.OrderContractSelect;

export type OrderQuoteRow = {
  quotedValue: Prisma.Decimal | null;
  quoteVatRate: Prisma.Decimal | null;
  quoteVatValue: Prisma.Decimal | null;
  quoteObservations: string | null;
  quoteRespondedAt: Date | null;
};

export type OrderContractVehicleRow = {
  plate: string;
  vehicleType: string | null;
  driver: string | null;
  driverDocument: string | null;
  arl: string | null;
  nombres: string | null;
  apellidos: string | null;
  identificacion: string | null;
};

export type OrderContractRow = {
  legalRepresentative: string | null;
  legalRepresentativeDocument: string | null;
  legalRepresentativeDocumentPlace: string | null;
  contractStartDate: Date | null;
  contractEndDate: Date | null;
  contractDurationMonths: number | null;
  vehicles: OrderContractVehicleRow[];
};

export type OrderQuoteChanges = {
  quotedValue?: number | null;
  quoteVatRate?: number | null;
  quoteVatValue?: number | null;
  quoteObservations?: string | null;
  quoteRespondedAt?: Date | null;
};

export type OrderLegalRepresentative = {
  legalRepresentative?: string | null;
  legalRepresentativeDocument?: string | null;
  legalRepresentativeDocumentPlace?: string | null;
};

export function orderQuoteFields(quote: OrderQuoteRow | null | undefined) {
  return {
    quotedValue: quote?.quotedValue ?? null,
    quoteVatRate: quote?.quoteVatRate ?? null,
    quoteVatValue: quote?.quoteVatValue ?? null,
    quoteObservations: quote?.quoteObservations ?? null,
    quoteRespondedAt: quote?.quoteRespondedAt ?? null,
  };
}

function toContractVehicle(row: OrderContractVehicleRow): ContractVehicle {
  return {
    plate: row.plate,
    ...(row.driver !== null ? { driver: row.driver } : {}),
    ...(row.vehicleType !== null ? { vehicleType: row.vehicleType } : {}),
    ...(row.driverDocument !== null
      ? { driverDocument: row.driverDocument }
      : {}),
    ...(row.arl !== null ? { arl: row.arl } : {}),
    ...(row.nombres !== null ? { nombres: row.nombres } : {}),
    ...(row.apellidos !== null ? { apellidos: row.apellidos } : {}),
    ...(row.identificacion !== null
      ? { identificacion: row.identificacion }
      : {}),
  };
}

export function orderContractFields(
  contract: OrderContractRow | null | undefined,
) {
  const vehicles = contract?.vehicles ?? [];
  return {
    legalRepresentative: contract?.legalRepresentative ?? null,
    legalRepresentativeDocument: contract?.legalRepresentativeDocument ?? null,
    legalRepresentativeDocumentPlace:
      contract?.legalRepresentativeDocumentPlace ?? null,
    contractStartDate: contract?.contractStartDate ?? null,
    contractEndDate: contract?.contractEndDate ?? null,
    contractDurationMonths: contract?.contractDurationMonths ?? null,
    contractVehicles:
      vehicles.length > 0 ? vehicles.map(toContractVehicle) : null,
  };
}

function hasValue(values: Record<string, unknown>): boolean {
  return Object.values(values).some(
    (value) => value !== null && value !== undefined,
  );
}

export function legalRepresentativeOf(
  input: OrderLegalRepresentative,
): Required<OrderLegalRepresentative> {
  return {
    legalRepresentative: input.legalRepresentative ?? null,
    legalRepresentativeDocument: input.legalRepresentativeDocument ?? null,
    legalRepresentativeDocumentPlace:
      input.legalRepresentativeDocumentPlace ?? null,
  };
}

export function createOrderContract(
  input: OrderLegalRepresentative,
): Prisma.OrderContractCreateNestedOneWithoutOrderInput | undefined {
  const data = legalRepresentativeOf(input);
  return hasValue(data) ? { create: data } : undefined;
}

export function hasQuoteChanges(changes: OrderQuoteChanges): boolean {
  return Object.values(changes).some((value) => value !== undefined);
}

export function quoteChangesOf(changes: OrderQuoteChanges): OrderQuoteChanges {
  return Object.fromEntries(
    Object.entries(changes).filter(([, value]) => value !== undefined),
  );
}

export function hasNonEmptyValue(values: Record<string, unknown>): boolean {
  return hasValue(values);
}

export function contractVehiclesCreate(
  vehicles: readonly ContractVehicle[] | null,
): Prisma.OrderContractVehicleCreateWithoutContractInput[] {
  return (vehicles ?? []).map((vehicle, index) => ({
    position: index + 1,
    plate: vehicle.plate,
    vehicleType: vehicle.vehicleType ?? null,
    driver: vehicle.driver ?? null,
    driverDocument: vehicle.driverDocument ?? null,
    arl: vehicle.arl ?? null,
    nombres: vehicle.nombres ?? null,
    apellidos: vehicle.apellidos ?? null,
    identificacion: vehicle.identificacion ?? null,
  }));
}
