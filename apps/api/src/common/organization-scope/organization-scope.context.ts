import { AsyncLocalStorage } from 'node:async_hooks';

export interface OrganizationScope {
  organizationId: string | null;
  crossOrganization: boolean;
  route: string;
}

const storage = new AsyncLocalStorage<OrganizationScope>();

export function currentOrganizationScope(): OrganizationScope | undefined {
  return storage.getStore();
}

export function runInOrganizationScope<T>(
  scope: OrganizationScope,
  fn: () => T,
): T {
  return storage.run(scope, fn);
}

export function withoutOrganizationScope<T>(fn: () => T): T {
  const current = storage.getStore();
  if (!current) return fn();
  return storage.run({ ...current, crossOrganization: true }, fn);
}
