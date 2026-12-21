import { Prisma, type SequenceScope } from '@prisma/client';

export type NextSequenceOptions = {
  scopeKey?: string;
  startAt?: number;
};

export async function nextSequence(
  tx: Prisma.TransactionClient,
  organizationId: string,
  scope: SequenceScope,
  step = 1,
  options: NextSequenceOptions = {},
): Promise<number> {
  const scopeKey = options.scopeKey ?? '';
  const startAt = Math.max(1, Math.trunc(options.startAt ?? 1));
  const target = startAt + step - 1;
  const rows = await tx.$queryRaw<Array<{ last_value: number }>>(Prisma.sql`
    INSERT INTO "sequence_counters" (
      "organization_id",
      "scope",
      "scope_key",
      "last_value",
      "updated_at"
    )
    VALUES (
      ${organizationId}::uuid,
      ${scope}::"SequenceScope",
      ${scopeKey},
      ${target}::integer,
      NOW()
    )
    ON CONFLICT ("organization_id", "scope", "scope_key")
    DO UPDATE SET
      "last_value" = GREATEST(
        "sequence_counters"."last_value" + ${step}::integer,
        ${target}::integer
      ),
      "updated_at" = NOW()
    RETURNING "last_value"
  `);
  const row = rows[0];
  if (!row) {
    throw new Error('No se pudo reservar el consecutivo.');
  }
  return Number(row.last_value);
}
