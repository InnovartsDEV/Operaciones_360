export const EXCLUSIVE_DEMAND_PORT = Symbol('EXCLUSIVE_DEMAND_PORT');

/**
 * Host-provided business data that route-scheduling has no way to compute
 * itself (e.g. a client's historical average waste load, derived from
 * bioger-360's waste-request items). Implemented by the host app's
 * integration module — this module never queries the host's data directly.
 */
export interface ExclusiveDemandPort {
  estimateClientDailyLoad(
    organizationId: string,
    clientId: string | null,
    excludeRequestId?: string,
    targetUnitId?: string | null,
  ): Promise<number | null>;
}
