import type { OrderWorkflowCheck } from '@repo/shared';
import {
  findBusyService,
  hasActiveServices,
  type ServiceProgress,
} from '../../waste-requests/domain/order-services';

export type OrderCheckFacts = Partial<Record<OrderWorkflowCheck, boolean>>;

export type OrderSnapshot = {
  readonly clientSiesaVerified: boolean;
  readonly carteraHasOverdue: boolean | null;
  readonly carteraCheckFailed: boolean | null;
  readonly requiresTransport: boolean;
  readonly tripsCount: number | null;
  readonly pendienteDeProgramacion: boolean;
  readonly services: readonly ServiceProgress[];
};

export function orderChecks(
  snapshot: OrderSnapshot | null,
  facts: OrderCheckFacts = {},
): Record<string, boolean> {
  const derived: OrderCheckFacts = snapshot
    ? {
        'cliente-verificado': snapshot.clientSiesaVerified,
        'cartera-al-dia':
          snapshot.carteraHasOverdue !== true &&
          snapshot.carteraCheckFailed !== true,
        'cartera-consultable': snapshot.carteraCheckFailed !== true,
        'mora-confirmada': snapshot.carteraHasOverdue === true,
        'ejes-definidos':
          !snapshot.requiresTransport || snapshot.tripsCount !== null,
        'con-pendiente-programacion': snapshot.pendienteDeProgramacion,
        'sin-servicios-activos': !hasActiveServices(snapshot.services),
        'sin-servicios-en-curso': !findBusyService(snapshot.services),
      }
    : {};
  const merged: Record<string, boolean> = {};
  for (const [key, value] of Object.entries({ ...derived, ...facts })) {
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}
