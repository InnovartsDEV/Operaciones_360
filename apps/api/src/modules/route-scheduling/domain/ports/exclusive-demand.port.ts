import type { ScheduledWasteRequestService } from '@repo/shared';

export const EXCLUSIVE_DEMAND_PORT = Symbol('EXCLUSIVE_DEMAND_PORT');

export interface ExternalVehicleLoad {
  id: string;
  label: string;
  estimatedLoad: number;
  pickupTime: string | null;
  durationMinutes: number | null;
}

/**
 * Host-provided demand for vehicle capacity that originates outside this
 * module (e.g. waste-request ad-hoc scheduling). Implemented by the host
 * app's integration module — this module never queries the host's data
 * directly.
 */
export interface ExclusiveDemandPort {
  findCommitmentsByDate(
    organizationId: string,
    date: Date,
  ): Promise<ScheduledWasteRequestService[]>;

  findVehicleLoadsByDate(
    organizationId: string,
    vehicleId: string,
    date: Date,
    excludeRequestId?: string,
  ): Promise<ExternalVehicleLoad[]>;

  estimateClientDailyLoad(
    organizationId: string,
    clientId: string | null,
    excludeRequestId?: string,
  ): Promise<number | null>;
}
