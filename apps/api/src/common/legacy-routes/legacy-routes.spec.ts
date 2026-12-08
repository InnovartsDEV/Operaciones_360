import { findLegacyRoute, LEGACY_ROUTE_RENAMES } from './legacy-routes';

describe('findLegacyRoute', () => {
  it.each([
    ['/api/waste-requests', 'orders'],
    ['/api/waste-requests/abc/quote?x=1', 'orders'],
    ['/api/clients/123/tarifas-residuo', 'clients/:clientId/tariffs/items'],
    [
      '/api/clients/123/tarifas-vehiculo/9',
      'clients/:clientId/tariffs/vehicles',
    ],
    ['/api/tarifas-residuo/9', 'tariffs/items'],
    ['/api/client-portal/organizations/o1/drafts', 'customer-portal'],
    ['/api/weighing/trips', 'weighings'],
    ['/api/siesa/clients/sync', 'integrations/siesa'],
  ])('maps %s to %s', (url, current) => {
    expect(findLegacyRoute(url)?.current).toBe(current);
  });

  it.each([
    '/api/orders',
    '/api/weighings',
    '/api/customer-portal/services',
    '/api/clients/123/fleet',
    '/api/integrations/siesa/clients/sync',
    '/api/tariffs/items',
    '/waste-requests',
    '/api/weighing-settings',
  ])('ignores %s', (url) => {
    expect(findLegacyRoute(url)).toBeNull();
  });

  it('has a distinct current route for every legacy route', () => {
    const legacy = LEGACY_ROUTE_RENAMES.map((rename) => rename.legacy);
    expect(new Set(legacy).size).toBe(legacy.length);
    for (const rename of LEGACY_ROUTE_RENAMES) {
      expect(rename.current).not.toBe(rename.legacy);
    }
  });
});
