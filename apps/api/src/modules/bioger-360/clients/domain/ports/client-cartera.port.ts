import type { ClientCarteraValue } from '../entities/client-list-filter.entity';

export const CLIENT_CARTERA_PORT = Symbol('CLIENT_CARTERA_PORT');

export type ClientCarteraSnapshot = {
  statuses: Map<string, ClientCarteraValue>;
  checkedAt: string | null;
  stale: boolean;
};

export type ClientCarteraPort = {
  getSnapshot(organizationId: string): Promise<ClientCarteraSnapshot>;
  resolveForClients(
    organizationId: string,
    clients: { id: string; code: string }[],
  ): Promise<Map<string, ClientCarteraValue>>;
  warmUp(organizationId: string): Promise<void>;
};
