import type { CodeNameRef } from '@repo/shared';

export const WASTE_TREATMENT_CATALOG_PORT = Symbol(
  'WASTE_TREATMENT_CATALOG_PORT',
);

export type CatalogTreatment = {
  id: string;
  name: string;
  disposalSite: CodeNameRef | null;
};

export interface WasteTreatmentCatalogPort {
  findTreatmentsByWasteTypes(
    organizationId: string,
    wasteTypeIds: string[],
  ): Promise<Record<string, CatalogTreatment[]>>;
}
