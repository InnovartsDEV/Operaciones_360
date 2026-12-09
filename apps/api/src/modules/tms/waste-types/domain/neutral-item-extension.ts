import type { ItemExtensionPort } from './ports/item-extension.port';

export const NEUTRAL_ITEM_EXTENSION: ItemExtensionPort = {
  include: {},
  keys: [],
  create: () => ({}),
  update: () => Promise.resolve({}),
  fields: () => ({ codigoRespel: null, peligroso: false, ordinario: false }),
  countReferences: () => Promise.resolve(0),
};
