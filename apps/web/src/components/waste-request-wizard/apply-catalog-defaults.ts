import type { CreateWasteRequest, WasteTypeCatalog } from '@repo/shared';

type WasteRequestItemInput = CreateWasteRequest['items'][number];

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
        if (!updated.tariffId && preferredTreatmentId) {
            const forTreatment = catalog.tariffs.filter(
                (t) => t.tratamientoId === preferredTreatmentId,
            );
            if (forTreatment.length > 0) {
                updated.tariffId = forTreatment[0].id;
                changed = true;
            }
        }
        if (!updated.disposalSiteId && catalog.disposalSite?.id) {
            updated.disposalSiteId = catalog.disposalSite.id;
            changed = true;
        }
        return updated;
    });
    return { items: next, changed };
}
