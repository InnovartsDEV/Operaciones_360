import type { QueryClient } from '@tanstack/react-query';
import type { CreateWasteRequest, WasteTypeCatalog } from '@repo/shared';

type WasteRequestItemInput = CreateWasteRequest['items'][number];

export function resolveItemDisposalSiteId(
    catalog: WasteTypeCatalog | null | undefined,
    treatmentId: string | null | undefined,
): string | null {
    if (!treatmentId) return null;
    return catalog?.treatments.find((t) => t.id === treatmentId)?.disposalSite?.id ?? null;
}

export function applyCatalogDefaults(
    items: WasteRequestItemInput[],
    catalogsByWasteType: Record<string, WasteTypeCatalog>,
): { items: WasteRequestItemInput[]; changed: boolean } {
    let changed = false;
    const next = items.map((item) => {
        const catalog = catalogsByWasteType[item.wasteTypeId];
        if (!catalog) return item;
        const updated = { ...item };
        const preferredTreatmentId =
            updated.treatmentId ??
            (catalog.treatments.length === 1 ? catalog.treatments[0].id : null);
        if (!updated.treatmentId && preferredTreatmentId) {
            updated.treatmentId = preferredTreatmentId;
            changed = true;
        }
        if (!updated.tarifaResiduoId && preferredTreatmentId) {
            const forPair = catalog.tariffs.filter(
                (t) =>
                    t.wasteTypeId === item.wasteTypeId && t.tratamientoId === preferredTreatmentId,
            );
            if (forPair.length > 0) {
                updated.tarifaResiduoId = forPair[0].id;
                changed = true;
            }
        }
        const derivedDisposalSiteId = resolveItemDisposalSiteId(catalog, updated.treatmentId);
        if ((updated.disposalSiteId ?? null) !== derivedDisposalSiteId) {
            updated.disposalSiteId = derivedDisposalSiteId;
            changed = true;
        }
        return updated;
    });
    return { items: next, changed };
}

export function withDerivedDisposalSites<T extends WasteRequestItemInput>(
    items: T[],
    catalogsByWasteType: Record<string, WasteTypeCatalog | undefined>,
): T[] {
    return items.map((item) => ({
        ...item,
        disposalSiteId: resolveItemDisposalSiteId(
            catalogsByWasteType[item.wasteTypeId],
            item.treatmentId,
        ),
    }));
}

export function readCachedCatalogs(
    queryClient: QueryClient,
    documentNumber: string,
    items: WasteRequestItemInput[],
): Record<string, WasteTypeCatalog | undefined> {
    const map: Record<string, WasteTypeCatalog | undefined> = {};
    for (const item of items) {
        if (!item.wasteTypeId || item.wasteTypeId in map) continue;
        map[item.wasteTypeId] = queryClient.getQueryData<WasteTypeCatalog>([
            'waste-type-catalog',
            documentNumber,
            item.wasteTypeId,
        ]);
    }
    return map;
}
