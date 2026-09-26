import { Prisma } from '@prisma/client';
import { upsertResultInTx } from './prisma-scheduled-service-result.repository';

type DischargeRow = {
  id: string;
  scheduledServiceResultId: string;
  wasteTypeId: string;
  quantity: Prisma.Decimal;
  measurementUnitId: string | null;
  createdAt: Date;
};

function makeTx(existing: DischargeRow[]) {
  let rows = [...existing];
  const result = {
    id: 'r-1',
    organizationId: 'org-1',
    scheduledServiceId: 's-1',
    executionResult: 'EJECUTADO',
    servicesAttendedCount: 1,
    manifestNumber: 'MAN-1',
    photoStoragePath: 'photo.jpg',
    photoMimeType: 'image/jpeg',
    recordedAt: new Date(),
    recordedByMemberId: null,
    createdAt: new Date(),
  };
  const tx = {
    member: { findUnique: jest.fn().mockResolvedValue({ id: 'm-1' }) },
    scheduledServiceResult: {
      upsert: jest.fn().mockResolvedValue(result),
      findUniqueOrThrow: jest.fn(() =>
        Promise.resolve({ ...result, discharges: rows }),
      ),
    },
    scheduledServiceDischarge: {
      findMany: jest.fn(() =>
        Promise.resolve(rows.filter((row) => row.measurementUnitId !== null)),
      ),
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
  it('keeps the driver measurement unit when a staff save omits it', async () => {
    const tx = makeTx([
      {
        id: 'd-0',
        scheduledServiceResultId: 'r-1',
        wasteTypeId: 'wt-1',
        quantity: new Prisma.Decimal(12),
        measurementUnitId: 'mu-kg',
        createdAt: new Date(),
      },
    ]);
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
        wasteTypeId: 'wt-1',
        quantity: 15,
        measurementUnitId: 'mu-kg',
      },
      { id: 'd-1', wasteTypeId: 'wt-2', quantity: 3, measurementUnitId: null },
    ]);
  });

  it('uses the provided measurement unit over the stored one', async () => {
    const tx = makeTx([
      {
        id: 'd-0',
        scheduledServiceResultId: 'r-1',
        wasteTypeId: 'wt-1',
        quantity: new Prisma.Decimal(12),
        measurementUnitId: 'mu-kg',
        createdAt: new Date(),
      },
    ]);
    const result = await upsertResultInTx(tx as never, {
      ...baseInput,
      discharges: [
        { wasteTypeId: 'wt-1', quantity: 2, measurementUnitId: 'mu-t' },
      ],
    });
    expect(result.discharges).toEqual([
      {
        id: 'd-0',
        wasteTypeId: 'wt-1',
        quantity: 2,
        measurementUnitId: 'mu-t',
      },
    ]);
  });
});
