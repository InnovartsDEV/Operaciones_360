export const SIESA_AUTH_STRATEGY = Symbol('SIESA_AUTH_STRATEGY');

export interface SiesaAuthStrategyPort {
  getAuthHeaders(): Promise<Record<string, string>>;
}
