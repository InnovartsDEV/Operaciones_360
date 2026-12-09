import { WasteDisposalSiteTreatmentLinks } from './waste-disposal-site-treatment-links';
import { NEUTRAL_DISPOSAL_SITE_TREATMENT_LINKS } from '../../tms/disposal-sites/domain/neutral-disposal-site-treatment-links';
import type { PrismaService } from '../../platform/prisma/prisma.service';

const ref = (id: string) => ({
  id,
  code: id.toUpperCase(),
  name: `Nombre ${id}`,
});

describe('WasteDisposalSiteTreatmentLinks', () => {
  const prisma = {
    wasteTreatmentRule: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { id: 'r1', wasteType: ref('i1'), tratamiento: ref('t1') },
        ]),
      count: jest.fn().mockResolvedValue(2),
    },
  };
  const links = new WasteDisposalSiteTreatmentLinks(
    prisma as unknown as PrismaService,
  );

  it('lists the treatment and item pairs of the cell', async () => {
    await expect(links.findTreatmentLinks('c1')).resolves.toEqual([
      { id: 'r1', wasteType: ref('i1'), treatment: ref('t1') },
    ]);
    expect(prisma.wasteTreatmentRule.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { disposalSiteId: 'c1', tratamiento: { deletedAt: null } },
      }),
    );
  });

  it('counts only active, not deleted treatments', async () => {
    await expect(links.countActiveTreatmentLinks('c1')).resolves.toBe(2);
    expect(prisma.wasteTreatmentRule.count).toHaveBeenCalledWith({
      where: {
        disposalSiteId: 'c1',
        tratamiento: { deletedAt: null, active: true },
      },
    });
  });
});

describe('NEUTRAL_DISPOSAL_SITE_TREATMENT_LINKS', () => {
  it('has no treatments and never blocks a cell', async () => {
    await expect(
      NEUTRAL_DISPOSAL_SITE_TREATMENT_LINKS.findTreatmentLinks('c1'),
    ).resolves.toEqual([]);
    await expect(
      NEUTRAL_DISPOSAL_SITE_TREATMENT_LINKS.countActiveTreatmentLinks('c1'),
    ).resolves.toBe(0);
  });
});
