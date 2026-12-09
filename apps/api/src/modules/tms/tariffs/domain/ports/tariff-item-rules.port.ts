export const TARIFF_ITEM_RULES = Symbol('TARIFF_ITEM_RULES');

export type TreatmentScoped = { tratamientoId?: string | null | undefined };

export interface TariffItemRulesPort {
  scopeTreatment<T extends TreatmentScoped>(
    organizationId: string,
    dto: T,
    isNew: boolean,
  ): Promise<T>;
  treatmentExists(
    organizationId: string,
    treatmentId: string,
  ): Promise<boolean>;
  treatmentAppliesTo(treatmentId: string, itemTypeId: string): Promise<boolean>;
}
