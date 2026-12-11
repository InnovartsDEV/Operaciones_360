import type { Prisma } from '@prisma/client';

type Db = Pick<
  Prisma.TransactionClient,
  'orderStatusChange' | 'orderRequirementCheck'
>;

export async function currentStageEntryId(
  db: Db,
  orderId: string,
  status: string,
): Promise<string | null> {
  const entry = await db.orderStatusChange.findFirst({
    where: { orderId, toStatus: status },
    orderBy: [{ changedAt: 'desc' }, { id: 'desc' }],
    select: { id: true },
  });
  return entry?.id ?? null;
}

export async function manualRequirementsDone(
  db: Db,
  orderId: string,
  stageEntryChangeId: string | null,
): Promise<Set<string>> {
  if (!stageEntryChangeId) return new Set();
  const rows = await db.orderRequirementCheck.findMany({
    where: { orderId, stageEntryChangeId, revokedAt: null },
    select: { requirement: { select: { code: true } } },
  });
  return new Set(rows.map((row) => row.requirement.code));
}

export type ActiveRequirementCheck = {
  readonly id: string;
  readonly checkedAt: Date;
  readonly checkedByUserId: string;
  readonly note: string | null;
};

export async function activeRequirementChecks(
  db: Db,
  orderId: string,
  stageEntryChangeId: string | null,
): Promise<Map<string, ActiveRequirementCheck>> {
  if (!stageEntryChangeId) return new Map();
  const rows = await db.orderRequirementCheck.findMany({
    where: { orderId, stageEntryChangeId, revokedAt: null },
    select: {
      id: true,
      checkedAt: true,
      checkedByUserId: true,
      note: true,
      requirement: { select: { code: true } },
    },
  });
  return new Map(
    rows.map((row) => [
      row.requirement.code,
      {
        id: row.id,
        checkedAt: row.checkedAt,
        checkedByUserId: row.checkedByUserId,
        note: row.note,
      },
    ]),
  );
}
