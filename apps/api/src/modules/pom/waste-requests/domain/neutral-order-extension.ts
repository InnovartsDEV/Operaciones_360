import type { OrderExtensionPort } from './ports/order-extension.port';

export const NEUTRAL_ORDER_EXTENSION: OrderExtensionPort = {
  orderInclude: {},
  lineInclude: {},
  orderKeys: [],
  lineKeys: [],
  orderCreate: () => ({}),
  orderUpdate: () => ({}),
  lineCreate: () => ({}),
  lineUpdate: () => ({}),
  clearOrder: () => Promise.resolve(),
  lineWhereTreatment: () => ({ id: { in: [] } }),
  orderFields: () => ({
    isPublicUtility: false,
    nuapCode: null,
    contractType: null,
    generators: [],
  }),
  lineFields: () => ({
    treatmentId: null,
    disposalSiteId: null,
    treatment: null,
  }),
};
