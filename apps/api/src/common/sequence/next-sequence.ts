import type { Prisma, SequenceScope } from '@prisma/client';

/**
 * Reserva el siguiente valor (o los siguientes `step` valores) de un consecutivo de la organización
 * y devuelve el último valor reservado. Debe llamarse dentro de la transacción que usa el número,
 * para que un rollback no deje huecos.
 *
 * Con `step > 1` los valores reservados son `resultado - step + 1` … `resultado`.
 */
export async function nextSequence(
  tx: Prisma.TransactionClient,
  organizationId: string,
  scope: SequenceScope,
  step = 1,
): Promise<number> {
  const counter = await tx.sequenceCounter.upsert({
    where: {
      organizationId_scope_scopeKey: { organizationId, scope, scopeKey: '' },
    },
    create: { organizationId, scope, lastValue: step },
    update: { lastValue: { increment: step } },
    select: { lastValue: true },
  });
  return counter.lastValue;
}
