export const WASTE_TREATMENT_CATALOG_PORT = Symbol(
  'WASTE_TREATMENT_CATALOG_PORT',
);

export type CatalogTreatment = {
  id: string;
  name: string;
};

export interface WasteTreatmentCatalogPort {
  findTreatmentsByWasteTypes(
    organizationId: string,
    wasteTypeIds: string[],
  ): Promise<Record<string, CatalogTreatment[]>>;
}
