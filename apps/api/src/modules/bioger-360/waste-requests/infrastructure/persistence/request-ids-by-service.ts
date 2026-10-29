import type { Prisma } from '@prisma/client';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function requestIdsByService(
  client: Prisma.TransactionClient,
  serviceIds: readonly string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (serviceIds.length === 0) return result;
  const rows = await client.scheduledService.findMany({
    where: {
      id: { in: [...new Set(serviceIds)] },
      externalRequestId: { not: null },
    },
    select: { id: true, externalRequestId: true },
  });
  for (const row of rows) {
    if (row.externalRequestId && UUID_PATTERN.test(row.externalRequestId)) {
      result.set(row.id, row.externalRequestId);
    }
  }
  return result;
}
