import type { Prisma } from '@prisma/client';

export async function nextRequestSequence(
  tx: Prisma.TransactionClient,
  externalRequestId: string | null | undefined,
): Promise<number | null> {
  if (!externalRequestId) return null;
  const { _max } = await tx.scheduledService.aggregate({
    where: { externalRequestId },
    _max: { requestSequence: true },
  });
  return (_max.requestSequence ?? 0) + 1;
}
