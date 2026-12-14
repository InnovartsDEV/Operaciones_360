import type { SiesaConnectionTarget } from './siesa-http-client.port';

export const SIESA_AUTH_STRATEGY = Symbol('SIESA_AUTH_STRATEGY');

export interface SiesaAuthStrategyPort {
  getAuthHeaders(
    connection: SiesaConnectionTarget,
  ): Promise<Record<string, string>>;
}
