import type { QuoteBreakdown, QuoteBreakdownItem } from '@repo/shared';
import type { WasteRequest } from './entities/waste-request.entity';

export type { QuoteBreakdown, QuoteBreakdownItem };

type NamedCatalog = { id: string; name: string }[];

const nameOf = (catalog: NamedCatalog, id: string): string =>
  catalog.find((entry) => entry.id === id)?.name ?? id;

export function buildQuoteBreakdown(
  wasteRequest: WasteRequest,
  catalogs: { wasteType: NamedCatalog; measurementUnit: NamedCatalog },
): QuoteBreakdown {
  const items = wasteRequest.items.map((item) => ({
    wasteTypeName: nameOf(catalogs.wasteType, item.wasteTypeId),
    treatmentName: item.treatment?.name ?? null,
    quantity: item.approximateQuantity,
    unitName: nameOf(catalogs.measurementUnit, item.measurementUnitId),
    unitValue: item.tariffValue,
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
    vehicleTariffValue: wasteRequest.vehicleTariffValue,
    transportValue: wasteRequest.transportValue,
    total: wasteRequest.tariffValue,
    quotedValue: wasteRequest.quotedValue,
  };
}
