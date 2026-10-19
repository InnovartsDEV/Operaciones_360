import {
  ordinaryWasteBlockedMessage,
  wasteTypeNotAllowedMessage,
} from '@repo/shared';
import type { ClientWasteTypesPort } from './ports/client-waste-types.port';

export async function findWasteEligibilityError(
  port: ClientWasteTypesPort,
  organizationId: string,
  clientId: string,
  serviceDate: string,
  wasteTypeIds: string[],
): Promise<string | null> {
  if (wasteTypeIds.length === 0) return null;
  const allowed = new Set(
    (
      await port.findAllowedWasteTypes(organizationId, clientId, serviceDate)
    ).map((wasteType) => wasteType.id),
  );
  const rejected = wasteTypeIds.find((id) => !allowed.has(id));
  if (!rejected) return null;
  const rejection = await port.describeRejection(
    organizationId,
    clientId,
    rejected,
  );
  return rejection.blockedAsOrdinary
    ? ordinaryWasteBlockedMessage(rejection.clientName, rejection.wasteTypeName)
    : wasteTypeNotAllowedMessage(rejection.wasteTypeName, rejection.clientName);
}
