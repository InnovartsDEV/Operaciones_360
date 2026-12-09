import type { TariffExtensionPort } from './ports/tariff-extension.port';

export const NEUTRAL_TARIFF_EXTENSION: TariffExtensionPort = {
  include: {},
  treatmentSelect: {},
  keys: [],
  treatmentIdOf: () => null,
  treatmentOf: () => null,
  whereTreatment: (treatmentId) => (treatmentId ? { id: { in: [] } } : {}),
  create: () => ({}),
  update: () => ({}),
  disposalSites: () => Promise.resolve(new Map()),
};
