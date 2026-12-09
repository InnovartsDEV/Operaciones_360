import type { ClientExtensionPort } from './ports/client-extension.port';

export const NEUTRAL_CLIENT_EXTENSION: ClientExtensionPort = {
  include: {},
  keys: [],
  create: () => ({}),
  update: () => Promise.resolve({}),
  fields: () => ({
    isHospital: false,
    isShip: false,
    domiciliary: false,
    environmentalAuthorityNum: null,
    isRouteSheet: false,
    validationType: 1,
  }),
};
