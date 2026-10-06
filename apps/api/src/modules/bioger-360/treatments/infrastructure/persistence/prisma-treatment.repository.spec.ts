import type { PrismaService } from '../../../../prisma/prisma.service';
import { PrismaTreatmentRepository } from './prisma-treatment.repository';

function build() {
  const deleteManyOp = Symbol('deleteMany');
  const upsertOps: symbol[] = [];
  const prisma = {
    tratamientoTipoResiduo: {
      deleteMany: jest.fn().mockReturnValue(deleteManyOp),
      upsert: jest.fn().mockImplementation(() => {
        const op = Symbol('upsert');
        upsertOps.push(op);
        return op;
      }),
    },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const repository = new PrismaTreatmentRepository(
    prisma as unknown as PrismaService,
  );
  return { repository, prisma, deleteManyOp, upsertOps };
}

describe('PrismaTreatmentRepository.replaceWasteTypes', () => {
  it('deletes the links of that treatment not present in the new items', async () => {
    const { repository, prisma } = build();

    await repository.replaceWasteTypes('tr-1', [
      { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
      { wasteTypeId: 'lodos', disposalSiteId: 'celda-02' },
    ]);

    expect(prisma.tratamientoTipoResiduo.deleteMany).toHaveBeenCalledWith({
      where: {
        tratamientoId: 'tr-1',
        wasteTypeId: { notIn: ['aceite', 'lodos'] },
      },
    });
  });

  it('upserts every item setting disposalSiteId on create and update', async () => {
    const { repository, prisma } = build();

    await repository.replaceWasteTypes('tr-1', [
      { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
      { wasteTypeId: 'lodos', disposalSiteId: 'celda-02' },
    ]);

    expect(prisma.tratamientoTipoResiduo.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.tratamientoTipoResiduo.upsert).toHaveBeenNthCalledWith(1, {
      where: {
        tratamientoId_wasteTypeId: {
          tratamientoId: 'tr-1',
          wasteTypeId: 'aceite',
        },
      },
      create: {
        tratamientoId: 'tr-1',
        wasteTypeId: 'aceite',
        disposalSiteId: 'celda-04',
      },
      update: { disposalSiteId: 'celda-04' },
    });
    expect(prisma.tratamientoTipoResiduo.upsert).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        create: {
          tratamientoId: 'tr-1',
          wasteTypeId: 'lodos',
          disposalSiteId: 'celda-02',
        },
        update: { disposalSiteId: 'celda-02' },
      }),
    );
  });

  it('runs the delete and the upserts in a single transaction, delete first', async () => {
    const { repository, prisma, deleteManyOp, upsertOps } = build();

    await repository.replaceWasteTypes('tr-1', [
      { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
    ]);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction).toHaveBeenCalledWith([
      deleteManyOp,
      ...upsertOps,
    ]);
  });

  it('with no items deletes every link of the treatment and upserts nothing', async () => {
    const { repository, prisma } = build();

    await repository.replaceWasteTypes('tr-1', []);

    expect(prisma.tratamientoTipoResiduo.deleteMany).toHaveBeenCalledWith({
      where: { tratamientoId: 'tr-1', wasteTypeId: { notIn: [] } },
    });
    expect(prisma.tratamientoTipoResiduo.upsert).not.toHaveBeenCalled();
  });
});
