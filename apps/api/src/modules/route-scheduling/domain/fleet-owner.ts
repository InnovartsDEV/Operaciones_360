import { BadRequestException } from '@nestjs/common';

export const VEHICLE_CLIENT_FLEET_ONLY_MESSAGE =
  'El vehículo pertenece a la flota de un cliente y solo puede usarse en servicios de ese mismo cliente.';
export const DRIVER_CLIENT_FLEET_ONLY_MESSAGE =
  'El conductor pertenece a la flota de un cliente y solo puede usarse en servicios de ese mismo cliente.';

export function isFleetAllowed(
  owner: { clientId: string | null },
  involvedClientIds: (string | null | undefined)[],
): boolean {
  if (!owner.clientId) return true;
  return (
    involvedClientIds.length > 0 &&
    involvedClientIds.every((clientId) => clientId === owner.clientId)
  );
}

export function assertVehicleFleetAllowed(
  vehicle: { clientId: string | null },
  involvedClientIds: (string | null | undefined)[],
) {
  if (!isFleetAllowed(vehicle, involvedClientIds)) {
    throw new BadRequestException(VEHICLE_CLIENT_FLEET_ONLY_MESSAGE);
  }
}

export function assertDriverFleetAllowed(
  driver: { clientId: string | null },
  involvedClientIds: (string | null | undefined)[],
) {
  if (!isFleetAllowed(driver, involvedClientIds)) {
    throw new BadRequestException(DRIVER_CLIENT_FLEET_ONLY_MESSAGE);
  }
}
