import { Prisma, type SequenceScope } from '@prisma/client';
import { nextSequence } from './next-sequence';

type QueryMock = jest.Mock<
  Promise<Array<{ last_value: number }>>,
  [Prisma.Sql]
>;

type CounterState = { key: string; value: number } | null;

function makeTx(existing?: { lastValue: number; scopeKey?: string }) {
  let state: CounterState = existing
    ? { key: existing.scopeKey ?? '', value: existing.lastValue }
    : null;
  const queryRaw: QueryMock = jest.fn((query) => {
    const values = (query as unknown as { values: unknown[] }).values;
    const scopeKey = String(values[2]);
    const target = Number(values[3]);
    const step = Number(values[4]);
    if (!state || state.key !== scopeKey) {
      state = { key: scopeKey, value: target };
    } else {
      state = { key: scopeKey, value: Math.max(state.value + step, target) };
    }
    return Promise.resolve([{ last_value: state.value }]);
  });
  return {
    tx: { $queryRaw: queryRaw } as unknown as Prisma.TransactionClient,
    queryRaw,
  };
}

describe('nextSequence', () => {
  it('uses the scope key and startAt in the atomic upsert', async () => {
    const { tx, queryRaw } = makeTx();
    const value = await nextSequence(tx, 'org-1', 'ORDER_FOLIO', 1, {
      scopeKey: '2026',
      startAt: 500,
    });

    expect(value).toBe(500);
    const query = queryRaw.mock.calls[0][0] as unknown as { values: unknown[] };
    expect(query.values).toEqual(
      expect.arrayContaining(['org-1', 'ORDER_FOLIO', '2026', 500]),
    );
  });

  it('keeps the last counter above startAt', async () => {
    const { tx } = makeTx({ lastValue: 12, scopeKey: '2026' });
    await expect(
      nextSequence(tx, 'org-1', 'ORDER_FOLIO', 1, {
        scopeKey: '2026',
        startAt: 5,
      }),
    ).resolves.toBe(13);
  });

  it('jumps to startAt when it is higher than the last counter', async () => {
    const { tx } = makeTx({ lastValue: 12, scopeKey: '2026' });
    await expect(
      nextSequence(tx, 'org-1', 'ORDER_FOLIO', 1, {
        scopeKey: '2026',
        startAt: 500,
      }),
    ).resolves.toBe(500);
  });

  it('reserves step values above the last counter from startAt', async () => {
    const { tx } = makeTx({ lastValue: 12 });
    await expect(
      nextSequence(tx, 'org-1', 'ORDER_FOLIO', 3, { startAt: 500 }),
    ).resolves.toBe(502);
  });

  it('reserves step values from startAt', async () => {
    const { tx } = makeTx();
    await expect(
      nextSequence(tx, 'org-1', 'DISCHARGE', 2, { startAt: 5 }),
    ).resolves.toBe(6);
  });

  it('increments normally without startAt', async () => {
    const { tx } = makeTx();
    await expect(
      nextSequence(tx, 'org-1', 'SERVICE_NUMBER' as SequenceScope),
    ).resolves.toBe(1);
    await expect(
      nextSequence(tx, 'org-1', 'SERVICE_NUMBER' as SequenceScope),
    ).resolves.toBe(2);
  });

  it('resets with a different scope key', async () => {
    const { tx } = makeTx({ lastValue: 42, scopeKey: '2025' });
    await expect(
      nextSequence(tx, 'org-1', 'ORDER_FOLIO', 1, {
        scopeKey: '2026',
        startAt: 1,
      }),
    ).resolves.toBe(1);
  });
});
