import { Prisma } from '@prisma/client';
import { upsertResultInTx } from './prisma-scheduled-service-result.repository';

type DischargeRow = {
  id: string;
  scheduledServiceResultId: string;
  organizationId: string;
  consecutive: number;
  wasteTypeId: string;
  quantity: Prisma.Decimal;
  measurementUnitId: string | null;
  createdAt: Date;
};

function makeTx(existing: DischargeRow[], counterStart = 0) {
  let rows = [...existing];
  let counter = counterStart;
  let photoRows: {
    id: string;
    kind: 'PHOTO' | 'SIGNATURE';
    storagePath: string;
    mimeType: string;
    position: number;
  }[] = [];
  const result = {
    id: 'r-1',
    organizationId: 'org-1',
    scheduledServiceId: 's-1',
    executionResult: 'EJECUTADO',
    servicesAttendedCount: 1,
    manifestNumber: 'MAN-1',
    receivedByName: null as string | null,
    receivedByDocument: null as string | null,
    recordedAt: new Date(),
    recordedByMemberId: null,
    createdAt: new Date(),
  };
  const tx = {
    member: { findUnique: jest.fn().mockResolvedValue({ id: 'm-1' }) },
    tripStopResult: {
      upsert: jest.fn(
        ({
          create,
          update,
        }: {
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => {
          Object.assign(result, create, update);
          return Promise.resolve(result);
        },
      ),
      findUniqueOrThrow: jest.fn(() =>
        Promise.resolve({ ...result, discharges: rows, photos: photoRows }),
      ),
    },
    stopEvidence: {
      deleteMany: jest.fn(
        ({
          where,
        }: {
          where: { scheduledServiceResultId: string; kind: string };
        }) => {
          photoRows = photoRows.filter((row) => row.kind !== where.kind);
          return Promise.resolve({ count: 0 });
        },
      ),
      createMany: jest.fn(
        ({
          data,
        }: {
          data: {
            scheduledServiceResultId: string;
            kind: 'PHOTO' | 'SIGNATURE';
            storagePath: string;
            mimeType: string;
            position: number;
          }[];
        }) => {
          photoRows = [
            ...photoRows,
            ...data.map((item, i) => ({ ...item, id: `ph-${i}` })),
          ];
          return Promise.resolve({ count: data.length });
        },
      ),
      create: jest.fn(
        ({
          data,
        }: {
          data: {
            scheduledServiceResultId: string;
            kind: 'PHOTO' | 'SIGNATURE';
            storagePath: string;
            mimeType: string;
            position: number;
          };
        }) => {
          photoRows = [...photoRows, { ...data, id: 'sig-1' }];
          return Promise.resolve(photoRows[photoRows.length - 1]);
        },
      ),
    },
    stopCollection: {
      findMany: jest.fn(() => Promise.resolve([...rows])),
      deleteMany: jest.fn(() => {
        rows = [];
        return Promise.resolve({ count: 0 });
      }),
      createMany: jest.fn(
        ({
          data,
        }: {
          data: {
            scheduledServiceResultId: string;
            organizationId: string;
            consecutive: number;
            wasteTypeId: string;
            quantity: number;
            measurementUnitId: string | null;
          }[];
        }) => {
          rows = data.map((item, i) => ({
            ...item,
            id: `d-${i}`,
            quantity: new Prisma.Decimal(item.quantity),
            createdAt: new Date(),
          }));
          return Promise.resolve({ count: rows.length });
        },
      ),
    },
    $queryRaw: jest.fn((query: Prisma.Sql) => {
      const values = (query as unknown as { values: unknown[] }).values;
      const target = Number(values[3]);
      const step = Number(values[4]);
      counter = counter === 0 ? target : Math.max(counter + step, target);
      return Promise.resolve([{ last_value: counter }]);
    }),
  };
  return tx;
}

const baseInput = {
  organizationId: 'org-1',
  scheduledServiceId: 's-1',
  executionResult: 'EJECUTADO' as const,
  servicesAttendedCount: 1,
  recordedByUserId: 'u-1',
};

describe('upsertResultInTx', () => {
  it('stores the received photos in order', async () => {
    const tx = makeTx([]);
    const result = await upsertResultInTx(tx as never, {
      ...baseInput,
      discharges: [],
      photos: [
        { storagePath: 'a.jpg', mimeType: 'image/jpeg' },
        { storagePath: 'b.webp', mimeType: 'image/webp' },
      ],
    });
    expect(result.photos).toEqual([
      { id: 'ph-0', storagePath: 'a.jpg', mimeType: 'image/jpeg', position: 0 },
      {
        id: 'ph-1',
        storagePath: 'b.webp',
        mimeType: 'image/webp',
        position: 1,
      },
    ]);
    expect(result.signature).toBeNull();
  });

  it('keeps existing photos when none are provided', async () => {
    const tx = makeTx([]);
    await upsertResultInTx(tx as never, { ...baseInput, discharges: [] });
    expect(tx.stopEvidence.deleteMany).not.toHaveBeenCalled();
    expect(tx.stopEvidence.createMany).not.toHaveBeenCalled();
  });

  it('stores signature separately and preserves it when photos are replaced', async () => {
    const tx = makeTx([]);
    const result = await upsertResultInTx(tx as never, {
      ...baseInput,
      discharges: [],
      receivedByName: 'Laura',
      receivedByDocument: 'CC 123',
      signature: { storagePath: 'sig.png', mimeType: 'image/png' },
      photos: [{ storagePath: 'a.jpg', mimeType: 'image/jpeg' }],
    });
    expect(result.signature).toEqual({
      id: 'sig-1',
      storagePath: 'sig.png',
      mimeType: 'image/png',
      position: 0,
    });
    expect(result.photos).toEqual([
      { id: 'ph-0', storagePath: 'a.jpg', mimeType: 'image/jpeg', position: 0 },
    ]);
    expect(result.receivedByName).toBe('Laura');
    expect(result.receivedByDocument).toBe('CC 123');

    const updated = await upsertResultInTx(tx as never, {
      ...baseInput,
      discharges: [],
      photos: [{ storagePath: 'b.jpg', mimeType: 'image/jpeg' }],
    });
    expect(updated.signature).toEqual(result.signature);
    expect(updated.receivedByName).toBe('Laura');
    expect(updated.receivedByDocument).toBe('CC 123');
    expect(updated.photos).toEqual([
      { id: 'ph-0', storagePath: 'b.jpg', mimeType: 'image/jpeg', position: 0 },
    ]);
  });

  it('keeps the driver measurement unit when a staff save omits it', async () => {
    const tx = makeTx(
      [
        {
          id: 'd-0',
          scheduledServiceResultId: 'r-1',
          organizationId: 'org-1',
          consecutive: 5,
          wasteTypeId: 'wt-1',
          quantity: new Prisma.Decimal(12),
          measurementUnitId: 'mu-kg',
          createdAt: new Date(),
        },
      ],
      9,
    );
    const result = await upsertResultInTx(tx as never, {
      ...baseInput,
      discharges: [
        { wasteTypeId: 'wt-1', quantity: 15 },
        { wasteTypeId: 'wt-2', quantity: 3 },
      ],
    });
    expect(result.discharges).toEqual([
      {
        id: 'd-0',
        consecutive: 5,
        wasteTypeId: 'wt-1',
        quantity: 15,
        measurementUnitId: 'mu-kg',
      },
      {
        id: 'd-1',
        consecutive: 10,
        wasteTypeId: 'wt-2',
        quantity: 3,
        measurementUnitId: null,
      },
    ]);
  });

  it('uses the provided measurement unit over the stored one', async () => {
    const tx = makeTx(
      [
        {
          id: 'd-0',
          scheduledServiceResultId: 'r-1',
          organizationId: 'org-1',
          consecutive: 5,
          wasteTypeId: 'wt-1',
          quantity: new Prisma.Decimal(12),
          measurementUnitId: 'mu-kg',
          createdAt: new Date(),
        },
      ],
      9,
    );
    const result = await upsertResultInTx(tx as never, {
      ...baseInput,
      discharges: [
        { wasteTypeId: 'wt-1', quantity: 2, measurementUnitId: 'mu-t' },
      ],
    });
    expect(result.discharges).toEqual([
      {
        id: 'd-0',
        consecutive: 5,
        wasteTypeId: 'wt-1',
        quantity: 2,
        measurementUnitId: 'mu-t',
      },
    ]);
  });

  it('assigns consecutive numbers from the organization counter to new discharges', async () => {
    const tx = makeTx([], 20);
    const result = await upsertResultInTx(tx as never, {
      ...baseInput,
      discharges: [
        { wasteTypeId: 'wt-1', quantity: 1 },
        { wasteTypeId: 'wt-2', quantity: 2 },
      ],
    });
    expect(result.discharges.map((d) => d.consecutive)).toEqual([21, 22]);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    const query = (tx.$queryRaw as unknown as jest.Mock<unknown, [Prisma.Sql]>)
      .mock.calls[0][0] as unknown as {
      values: unknown[];
    };
    expect(query.values).toEqual(
      expect.arrayContaining(['org-1', 'DISCHARGE', '', 2]),
    );
  });

  it('starts at 1 when the organization has no counter yet', async () => {
    const tx = makeTx([]);
    const result = await upsertResultInTx(tx as never, {
      ...baseInput,
      discharges: [{ wasteTypeId: 'wt-1', quantity: 1 }],
    });
    expect(result.discharges.map((d) => d.consecutive)).toEqual([1]);
  });

  it('does not touch the counter when every discharge keeps its consecutive', async () => {
    const tx = makeTx(
      [
        {
          id: 'd-0',
          scheduledServiceResultId: 'r-1',
          organizationId: 'org-1',
          consecutive: 3,
          wasteTypeId: 'wt-1',
          quantity: new Prisma.Decimal(12),
          measurementUnitId: null,
          createdAt: new Date(),
        },
      ],
      9,
    );
    const result = await upsertResultInTx(tx as never, {
      ...baseInput,
      discharges: [{ wasteTypeId: 'wt-1', quantity: 40 }],
    });
    expect(result.discharges.map((d) => d.consecutive)).toEqual([3]);
    expect(tx.$queryRaw).not.toHaveBeenCalled();
  });

  it('does not reuse the consecutive of a removed discharge', async () => {
    const tx = makeTx(
      [
        {
          id: 'd-0',
          scheduledServiceResultId: 'r-1',
          organizationId: 'org-1',
          consecutive: 4,
          wasteTypeId: 'wt-1',
          quantity: new Prisma.Decimal(12),
          measurementUnitId: null,
          createdAt: new Date(),
        },
      ],
      4,
    );
    const result = await upsertResultInTx(tx as never, {
      ...baseInput,
      discharges: [{ wasteTypeId: 'wt-2', quantity: 7 }],
    });
    expect(result.discharges.map((d) => d.consecutive)).toEqual([5]);
  });
});
