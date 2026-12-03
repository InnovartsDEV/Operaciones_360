import type { Prisma } from '@prisma/client';

export async function requestIdsByService(
  client: Prisma.TransactionClient,
  serviceIds: readonly string[],
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (serviceIds.length === 0) return result;
  const rows = await client.tripStop.findMany({
    where: {
      id: { in: [...new Set(serviceIds)] },
      externalRequestId: { not: null },
    },
    select: { id: true, externalRequestId: true },
  });
  for (const row of rows) {
    if (row.externalRequestId) result.set(row.id, row.externalRequestId);
  }
  return result;
}
