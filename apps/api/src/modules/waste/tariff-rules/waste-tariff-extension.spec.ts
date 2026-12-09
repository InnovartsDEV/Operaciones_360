import { WasteTariffExtension } from './waste-tariff-extension';
import { asWasteItemUnit, wasteItemUnitWhere } from './waste-tariff-rows';
import { NEUTRAL_TARIFF_EXTENSION } from '../../tms/tariffs/domain/neutral-tariff-extension';
import type { PrismaService } from '../../platform/prisma/prisma.service';

const site = { id: 'c1', code: 'C1', name: 'Celda 1' };

function build(links: object[] = []) {
  const prisma = {
    wasteTreatmentRule: { findMany: jest.fn().mockResolvedValue(links) },
  };
  return {
    prisma,
    extension: new WasteTariffExtension(prisma as unknown as PrismaService),
  };
}

describe('WasteTariffExtension', () => {
  it('reads the treatment of a tariff row', () => {
    const { extension } = build();
    const treatment = { id: 't1', code: 'T1', name: 'Incineración' };
    const row = { wasteDimension: { treatmentId: 't1', treatment } };
    expect(extension.treatmentIdOf(row)).toBe('t1');
    expect(extension.treatmentOf(row)).toEqual(treatment);
    expect(extension.treatmentIdOf({ wasteDimension: null })).toBeNull();
    expect(extension.treatmentOf({})).toBeNull();
  });

  it('filters by treatment, by no treatment, or not at all', () => {
    const { extension } = build();
    expect(extension.whereTreatment('t1')).toEqual({
      wasteDimension: { treatmentId: 't1' },
    });
    expect(extension.whereTreatment(null)).toEqual({
      wasteDimension: { is: null },
    });
    expect(extension.whereTreatment(undefined)).toEqual({});
  });

  it('writes the treatment only when there is one', () => {
    const { extension } = build();
    expect(extension.create('t1')).toEqual({
      wasteDimension: { create: { treatmentId: 't1' } },
    });
    expect(extension.create(undefined)).toEqual({});
    expect(extension.update('t1')).toEqual({
      wasteDimension: {
        upsert: {
          create: { treatmentId: 't1' },
          update: { treatmentId: 't1' },
        },
      },
    });
    expect(extension.update(null)).toEqual({});
  });

  it('finds the disposal site of each treatment and item pair', async () => {
    const { extension, prisma } = build([
      { tratamientoId: 't1', wasteTypeId: 'i1', disposalSite: site },
      { tratamientoId: 't2', wasteTypeId: 'i1', disposalSite: null },
    ]);
    const sites = await extension.disposalSites([
      { treatmentId: 't1', itemTypeId: 'i1' },
      { treatmentId: 't2', itemTypeId: 'i1' },
    ]);
    expect(sites.get('t1:i1')).toEqual(site);
    expect(sites.get('t2:i1')).toBeNull();
    expect(prisma.wasteTreatmentRule.findMany).toHaveBeenCalledTimes(1);
  });

  it('does not query without pairs', async () => {
    const { extension, prisma } = build();
    await expect(extension.disposalSites([])).resolves.toEqual(new Map());
    expect(prisma.wasteTreatmentRule.findMany).not.toHaveBeenCalled();
  });
});

describe('NEUTRAL_TARIFF_EXTENSION', () => {
  it('reads and writes no treatment', async () => {
    expect(NEUTRAL_TARIFF_EXTENSION.include).toEqual({});
    expect(NEUTRAL_TARIFF_EXTENSION.treatmentIdOf({})).toBeNull();
    expect(NEUTRAL_TARIFF_EXTENSION.create('t1')).toEqual({});
    expect(NEUTRAL_TARIFF_EXTENSION.update('t1')).toEqual({});
    expect(NEUTRAL_TARIFF_EXTENSION.whereTreatment(undefined)).toEqual({});
    expect(NEUTRAL_TARIFF_EXTENSION.whereTreatment('t1')).toEqual({
      id: { in: [] },
    });
    await expect(
      NEUTRAL_TARIFF_EXTENSION.disposalSites([
        { treatmentId: 't1', itemTypeId: 'i1' },
      ]),
    ).resolves.toEqual(new Map());
  });
});

describe('waste tariff rows', () => {
  it('maps a tariff row with its treatment', () => {
    expect(
      asWasteItemUnit({
        id: 'x',
        itemTypeId: 'i1',
        measurementUnitId: 'kg',
        wasteDimension: { treatmentId: 't1' },
      }),
    ).toEqual({
      id: 'x',
      wasteTypeId: 'i1',
      measurementUnitId: 'kg',
      tratamientoId: 't1',
    });
  });

  it('filters item tariffs by treatment', () => {
    expect(
      wasteItemUnitWhere({ wasteTypeId: 'i1', tratamientoId: 't1' }),
    ).toEqual({
      basis: 'ITEM_UNIT',
      itemTypeId: 'i1',
      wasteDimension: { treatmentId: 't1' },
    });
  });
});
