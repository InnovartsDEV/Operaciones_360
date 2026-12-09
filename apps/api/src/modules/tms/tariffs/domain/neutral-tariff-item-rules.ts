import type {
  TariffItemRulesPort,
  TreatmentScoped,
} from './ports/tariff-item-rules.port';

export const NEUTRAL_TARIFF_ITEM_RULES: TariffItemRulesPort = {
  scopeTreatment: <T extends TreatmentScoped>(
    _organizationId: string,
    dto: T,
  ) => Promise.resolve({ ...dto, tratamientoId: undefined }),
  treatmentExists: () => Promise.resolve(true),
  treatmentAppliesTo: () => Promise.resolve(true),
};
