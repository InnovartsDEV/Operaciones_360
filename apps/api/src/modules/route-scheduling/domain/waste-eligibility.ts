import {
  ordinaryWasteBlockedMessage,
  wasteTypeNotAllowedMessage,
} from '@repo/shared';
import type {
  ClientWasteType,
  ClientWasteTypesPort,
} from './ports/client-waste-types.port';

export async function findServiceWasteTypes(
  port: ClientWasteTypesPort,
  organizationId: string,
  clientId: string,
  serviceDate: string,
  plannedWasteTypeIds: string[] = [],
): Promise<ClientWasteType[]> {
  const allowed = await port.findAllowedWasteTypes(
    organizationId,
    clientId,
    serviceDate,
  );
  const allowedIds = new Set(allowed.map((wasteType) => wasteType.id));
  const missing = plannedWasteTypeIds.filter((id) => !allowedIds.has(id));
  if (missing.length === 0) return allowed;
  const missingIds = new Set(missing);
  const planned = (
    await port.findCatalogWasteTypes(organizationId, clientId)
  ).filter((wasteType) => missingIds.has(wasteType.id));
  return [...allowed, ...planned].sort((a, b) => a.name.localeCompare(b.name));
}

export function plannedWasteTypeIdsOf(service: {
  sourceType: string;
  wasteTypes?: { id: string }[];
}): string[] {
  return service.sourceType === 'FIXED_ROUTE'
    ? (service.wasteTypes ?? []).map((wasteType) => wasteType.id)
    : [];
}

export async function findWasteEligibilityError(
  port: ClientWasteTypesPort,
  organizationId: string,
  clientId: string,
  serviceDate: string,
  wasteTypeIds: string[],
  plannedWasteTypeIds: string[] = [],
): Promise<string | null> {
  if (wasteTypeIds.length === 0) return null;
  const allowed = new Set(
    (
      await port.findAllowedWasteTypes(organizationId, clientId, serviceDate)
    ).map((wasteType) => wasteType.id),
  );
  const planned = new Set(plannedWasteTypeIds);
  for (const id of wasteTypeIds) {
    if (allowed.has(id)) continue;
    const rejection = await port.describeRejection(
      organizationId,
      clientId,
      id,
    );
    if (rejection.blockedAsOrdinary) {
      return ordinaryWasteBlockedMessage(
        rejection.clientName,
        rejection.wasteTypeName,
      );
    }
    if (planned.has(id)) continue;
    return wasteTypeNotAllowedMessage(
      rejection.wasteTypeName,
      rejection.clientName,
    );
  }
  return null;
}
