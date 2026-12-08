export type LegacyRouteRename = {
  legacy: string;
  current: string;
};

export const LEGACY_ROUTE_RENAMES: readonly LegacyRouteRename[] = [
  {
    legacy: 'clients/:clientId/tarifas-residuo',
    current: 'clients/:clientId/tariffs/items',
  },
  {
    legacy: 'clients/:clientId/tarifas-vehiculo',
    current: 'clients/:clientId/tariffs/vehicles',
  },
  { legacy: 'waste-requests', current: 'orders' },
  { legacy: 'waste-types', current: 'items' },
  { legacy: 'tarifas-residuo', current: 'tariffs/items' },
  { legacy: 'tarifas-vehiculo', current: 'tariffs/vehicles' },
  { legacy: 'fixed-routes', current: 'route-templates' },
  { legacy: 'scheduled-services', current: 'trip-stops' },
  { legacy: 'route-schedule', current: 'schedule' },
  { legacy: 'transportation-companies', current: 'carriers' },
  { legacy: 'driver-crew-members', current: 'crew-members' },
  { legacy: 'weighing', current: 'weighings' },
  { legacy: 'client-portal', current: 'customer-portal' },
  { legacy: 'siesa', current: 'integrations/siesa' },
];

const API_PREFIX = '/api/';

function segmentsMatch(pattern: string[], path: string[]): boolean {
  if (path.length < pattern.length) return false;
  return pattern.every(
    (segment, index) => segment.startsWith(':') || segment === path[index],
  );
}

export function findLegacyRoute(url: string): LegacyRouteRename | null {
  const pathname = url.split('?')[0];
  if (!pathname.startsWith(API_PREFIX)) return null;
  const path = pathname.slice(API_PREFIX.length).split('/');
  return (
    LEGACY_ROUTE_RENAMES.find((rename) =>
      segmentsMatch(rename.legacy.split('/'), path),
    ) ?? null
  );
}
