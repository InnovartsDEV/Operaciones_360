import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../prisma/prisma.service';
import type { DisposalSiteRepositoryPort } from '../domain/ports/disposal-site.repository.port';
import { DisposalSitesService } from './disposal-sites.service';

const ORG = 'org-1';
const SITE_ID = 'celda-04';
const CONFLICT_MESSAGE =
  'La celda está asignada a tratamientos activos. Reasígnalos antes de eliminarla o inactivarla.';

function build(
  options: {
    linkCount?: number;
    siteOrg?: string | null;
    siteActive?: boolean;
  } = {},
) {
  const { linkCount = 0, siteOrg = ORG, siteActive = true } = options;
  const repository = {
    findById: jest
      .fn()
      .mockResolvedValue(
        siteOrg === null
          ? null
          : { id: SITE_ID, organizationId: siteOrg, active: siteActive },
      ),
    countActiveTreatmentLinks: jest.fn().mockResolvedValue(linkCount),
    findTreatmentLinks: jest.fn().mockResolvedValue([{ treatmentId: 'tr-1' }]),
    update: jest
      .fn()
      .mockImplementation((id: string, dto: object) =>
        Promise.resolve({ id, ...dto }),
      ),
    remove: jest.fn().mockResolvedValue({ id: SITE_ID }),
    findByCode: jest.fn().mockResolvedValue(null),
  };
  const prisma = { scale: { count: jest.fn().mockResolvedValue(0) } };
  const service = new DisposalSitesService(
    repository as unknown as DisposalSiteRepositoryPort,
    prisma as unknown as PrismaService,
  );
  return { service, repository, prisma };
}

describe('DisposalSitesService active treatment links guard', () => {
  describe('remove', () => {
    it('throws Conflict and does not delete when the cell has active treatment links', async () => {
      const { service, repository } = build({ linkCount: 2 });

      await expect(service.remove(SITE_ID, ORG)).rejects.toBeInstanceOf(
        ConflictException,
      );
      await expect(service.remove(SITE_ID, ORG)).rejects.toThrow(
        CONFLICT_MESSAGE,
      );
      expect(repository.countActiveTreatmentLinks).toHaveBeenCalledWith(
        SITE_ID,
      );
      expect(repository.remove).not.toHaveBeenCalled();
    });

    it('deletes when the cell has no active treatment links', async () => {
      const { service, repository } = build({ linkCount: 0 });

      await service.remove(SITE_ID, ORG);

      expect(repository.remove).toHaveBeenCalledWith(SITE_ID);
    });
  });

  describe('setActive', () => {
    it('throws Conflict and does not update when deactivating a cell in use', async () => {
      const { service, repository } = build({ linkCount: 1 });

      await expect(
        service.setActive(SITE_ID, ORG, false),
      ).rejects.toBeInstanceOf(ConflictException);
      await expect(service.setActive(SITE_ID, ORG, false)).rejects.toThrow(
        CONFLICT_MESSAGE,
      );
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('deactivates when the cell has no active treatment links', async () => {
      const { service, repository } = build({ linkCount: 0 });

      const result = await service.setActive(SITE_ID, ORG, false);

      expect(repository.update).toHaveBeenCalledWith(SITE_ID, {
        active: false,
      });
      expect(result.site).toEqual({ id: SITE_ID, active: false });
    });

    it('activating does not check treatment links', async () => {
      const { service, repository } = build({
        linkCount: 5,
        siteActive: false,
      });

      await service.setActive(SITE_ID, ORG, true);

      expect(repository.countActiveTreatmentLinks).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalledWith(SITE_ID, { active: true });
    });
  });

  describe('update', () => {
    it('throws Conflict and does not update when setting active false on a cell in use', async () => {
      const { service, repository } = build({ linkCount: 3 });

      await expect(
        service.update(SITE_ID, ORG, { active: false }),
      ).rejects.toThrow(CONFLICT_MESSAGE);

      expect(repository.update).not.toHaveBeenCalled();
    });

    it('updates with active false when there are no active treatment links', async () => {
      const { service, repository } = build({ linkCount: 0 });

      await service.update(SITE_ID, ORG, { active: false });

      expect(repository.update).toHaveBeenCalledWith(SITE_ID, {
        active: false,
      });
    });

    it('does not check links when active is true', async () => {
      const { service, repository } = build({ linkCount: 3 });

      await service.update(SITE_ID, ORG, { active: true });

      expect(repository.countActiveTreatmentLinks).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalledWith(SITE_ID, { active: true });
    });

    it('does not check links when active is not part of the update', async () => {
      const { service, repository } = build({ linkCount: 3 });

      await service.update(SITE_ID, ORG, { name: 'Celda 04 renombrada' });

      expect(repository.countActiveTreatmentLinks).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('findTreatmentLinks', () => {
    it('returns the links of a cell owned by the organization', async () => {
      const { service, repository } = build();

      const result = await service.findTreatmentLinks(SITE_ID, ORG);

      expect(repository.findTreatmentLinks).toHaveBeenCalledWith(SITE_ID);
      expect(result).toEqual([{ treatmentId: 'tr-1' }]);
    });

    it('throws NotFound for a cell of another organization', async () => {
      const { service, repository } = build({ siteOrg: 'org-2' });

      await expect(
        service.findTreatmentLinks(SITE_ID, ORG),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(repository.findTreatmentLinks).not.toHaveBeenCalled();
    });
  });
});
