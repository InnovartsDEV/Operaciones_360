import type { Client } from './client.entity';

export type ClientCarteraValue = 'overdue' | 'current' | 'unverified';

export const CLIENT_CARTERA_VALUES: readonly ClientCarteraValue[] = [
  'overdue',
  'current',
  'unverified',
];

export type ClientStatusFilter = 'active' | 'inactive';

export const CLIENT_STATUS_FILTERS: readonly ClientStatusFilter[] = [
  'active',
  'inactive',
];

export type ClientListFilters = {
  cartera?: ClientCarteraValue[];
  status?: ClientStatusFilter[];
  siesaVerified?: boolean;
};

export type ClientListItem = Client & {
  cartera: ClientCarteraValue;
};

export type ClientFilterOption<T extends string> = {
  value: T;
  count: number;
};

export type ClientFilterFacets = {
  status: ClientFilterOption<ClientStatusFilter>[];
  cartera: ClientFilterOption<ClientCarteraValue>[];
  siesaVerified: ClientFilterOption<'true' | 'false'>[];
  stale: boolean;
  checkedAt: string | null;
};

export function isClientCarteraValue(
  value: unknown,
): value is ClientCarteraValue {
  return (
    typeof value === 'string' &&
    (CLIENT_CARTERA_VALUES as readonly string[]).includes(value)
  );
}

export function isClientStatusFilter(
  value: unknown,
): value is ClientStatusFilter {
  return (
    typeof value === 'string' &&
    (CLIENT_STATUS_FILTERS as readonly string[]).includes(value)
  );
}
