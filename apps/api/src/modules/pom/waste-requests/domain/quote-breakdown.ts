import type { QuoteBreakdown, QuoteBreakdownItem } from '@repo/shared';
import type { WasteRequest } from './entities/waste-request.entity';

export type { QuoteBreakdown, QuoteBreakdownItem };

type NamedCatalog = { id: string; name: string }[];

const isNegotiated = (
  listValue: number | null,
  value: number | null,
): boolean => listValue !== null && value !== null && listValue !== value;

const nameOf = (catalog: NamedCatalog, id: string): string =>
  catalog.find((entry) => entry.id === id)?.name ?? id;

export function buildQuoteBreakdown(
  wasteRequest: WasteRequest,
  catalogs: { measurementUnit: NamedCatalog },
): QuoteBreakdown {
  const items = wasteRequest.items.map((item) => ({
    wasteTypeName: item.wasteType?.name ?? item.wasteTypeId,
    treatmentName: item.treatment?.name ?? null,
    quantity: item.approximateQuantity,
    unitName: nameOf(catalogs.measurementUnit, item.measurementUnitId),
    listValue: item.listTariffValue,
    unitValue: item.tariffValue,
    isNegotiated: isNegotiated(item.listTariffValue, item.tariffValue),
    lineValue: item.lineValue,
  }));
  const priced = items.filter((item) => item.lineValue !== null);
  const disposalSubtotal =
    priced.length === 0
      ? null
      : Math.round(
          priced.reduce((sum, item) => sum + (item.lineValue ?? 0), 0) * 100,
        ) / 100;
  return {
    items,
    disposalSubtotal,
    tripsCount: wasteRequest.tripsCount,
    listVehicleTariffValue: wasteRequest.listVehicleTariffValue,
    vehicleTariffValue: wasteRequest.vehicleTariffValue,
    vehicleIsNegotiated: isNegotiated(
      wasteRequest.listVehicleTariffValue,
      wasteRequest.vehicleTariffValue,
    ),
    transportValue: wasteRequest.transportValue,
    total: wasteRequest.tariffValue,
    quotedValue: wasteRequest.quotedValue,
    vatRate: wasteRequest.quoteVatRate,
    vatValue: wasteRequest.quoteVatValue,
    totalWithVat:
      wasteRequest.quotedValue === null
        ? null
        : Math.round(
            (wasteRequest.quotedValue + (wasteRequest.quoteVatValue ?? 0)) *
              100,
          ) / 100,
    adjustment:
      wasteRequest.quotedValue !== null &&
      wasteRequest.tariffValue !== null &&
      wasteRequest.quotedValue !== wasteRequest.tariffValue
        ? Math.round(
            (wasteRequest.quotedValue - wasteRequest.tariffValue) * 100,
          ) / 100
        : null,
  };
}
