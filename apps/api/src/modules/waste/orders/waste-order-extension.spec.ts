import type { Prisma } from '@prisma/client';
import { WasteOrderExtension } from './waste-order-extension';
import { NEUTRAL_ORDER_EXTENSION } from '../../pom/waste-requests/domain/neutral-order-extension';

const generator = (id: string, name: string) => ({
  generador: {
    id,
    name,
    documentTypeId: 'nit',
    documentNumber: `900${id}`,
    documentType: { name: 'NIT' },
  },
});

describe('WasteOrderExtension', () => {
  const extension = new WasteOrderExtension();

  it('writes the waste profile only when it carries data, and always the generators', () => {
    expect(
      extension.orderCreate({
        generatorIds: ['g1', 'g2'],
        isPublicUtility: false,
      }),
    ).toEqual({
      wasteProfile: undefined,
      generadores: { create: [{ generadorId: 'g1' }, { generadorId: 'g2' }] },
    });
    expect(
      extension.orderUpdate({ generatorIds: [], nuapCode: 'N-1' }),
    ).toEqual({
      wasteProfile: {
        create: { isPublicUtility: false, nuapCode: 'N-1', contractType: null },
      },
      generadores: { create: [] },
    });
  });

  it('writes the line profile only with a treatment or a disposal site', () => {
    expect(extension.lineCreate({})).toEqual({ wasteProfile: undefined });
    expect(
      extension.lineCreate({ treatmentId: 't1', disposalSiteId: null }),
    ).toEqual({
      wasteProfile: { create: { treatmentId: 't1', disposalSiteId: null } },
    });
  });

  it('upserts the line profile when tariffs are assigned', () => {
    const profile = { treatmentId: 't1', disposalSiteId: 'c1' };
    expect(extension.lineUpdate(profile)).toEqual({
      wasteProfile: { upsert: { create: profile, update: profile } },
    });
  });

  it('maps the row to the response fields, generators sorted by name', () => {
    const row = {
      wasteProfile: {
        isPublicUtility: true,
        nuapCode: 'N-1',
        contractType: 'A',
      },
      generadores: [generator('2', 'Zeta'), generator('1', 'Álamo')],
    };
    expect(extension.orderFields(row)).toEqual({
      isPublicUtility: true,
      nuapCode: 'N-1',
      contractType: 'A',
      generators: [
        {
          id: '1',
          name: 'Álamo',
          documentTypeId: 'nit',
          documentTypeName: 'NIT',
          documentNumber: '9001',
        },
        {
          id: '2',
          name: 'Zeta',
          documentTypeId: 'nit',
          documentTypeName: 'NIT',
          documentNumber: '9002',
        },
      ],
    });
  });

  it('answers the defaults when the order has no waste profile', () => {
    expect(extension.orderFields({})).toEqual(
      NEUTRAL_ORDER_EXTENSION.orderFields({}),
    );
    expect(extension.lineFields({ wasteProfile: null })).toEqual(
      NEUTRAL_ORDER_EXTENSION.lineFields({}),
    );
  });

  it('maps the line treatment', () => {
    const treatment = { id: 't1', name: 'Incineración', active: true };
    expect(
      extension.lineFields({
        wasteProfile: { treatmentId: 't1', disposalSiteId: 'c1', treatment },
      }),
    ).toEqual({ treatmentId: 't1', disposalSiteId: 'c1', treatment });
  });

  it('clears the order profile and generators before an edit', async () => {
    const tx = {
      orderWasteGenerator: { deleteMany: jest.fn().mockResolvedValue({}) },
      orderWaste: { deleteMany: jest.fn().mockResolvedValue({}) },
    };
    await extension.clearOrder(tx as unknown as Prisma.TransactionClient, 'o1');
    expect(tx.orderWasteGenerator.deleteMany).toHaveBeenCalledWith({
      where: { wasteRequestId: 'o1' },
    });
    expect(tx.orderWaste.deleteMany).toHaveBeenCalledWith({
      where: { orderId: 'o1' },
    });
  });

  it('filters lines by treatment', () => {
    expect(extension.lineWhereTreatment('t1')).toEqual({
      wasteProfile: { is: { treatmentId: 't1' } },
    });
  });
});

describe('NEUTRAL_ORDER_EXTENSION', () => {
  it('reads and writes nothing of waste', async () => {
    expect(NEUTRAL_ORDER_EXTENSION.orderInclude).toEqual({});
    expect(NEUTRAL_ORDER_EXTENSION.lineInclude).toEqual({});
    expect(
      NEUTRAL_ORDER_EXTENSION.orderCreate({
        generatorIds: ['g1'],
        nuapCode: 'N',
      }),
    ).toEqual({});
    expect(NEUTRAL_ORDER_EXTENSION.lineCreate({ treatmentId: 't1' })).toEqual(
      {},
    );
    await expect(
      NEUTRAL_ORDER_EXTENSION.clearOrder({} as Prisma.TransactionClient, 'o1'),
    ).resolves.toBeUndefined();
  });

  it('answers the same defaults as an order without waste profile', () => {
    expect(NEUTRAL_ORDER_EXTENSION.orderFields({})).toEqual({
      isPublicUtility: false,
      nuapCode: null,
      contractType: null,
      generators: [],
    });
    expect(NEUTRAL_ORDER_EXTENSION.lineFields({})).toEqual({
      treatmentId: null,
      disposalSiteId: null,
      treatment: null,
    });
  });

  it('matches no line when filtering by treatment', () => {
    expect(NEUTRAL_ORDER_EXTENSION.lineWhereTreatment('t1')).toEqual({
      id: { in: [] },
    });
  });
});
