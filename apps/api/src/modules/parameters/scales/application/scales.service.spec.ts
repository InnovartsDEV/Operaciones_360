import { ConflictException, NotFoundException } from '@nestjs/common';
import type { CreateScale, UpdateScale } from '@repo/shared';
import type { ScaleRepositoryPort } from '../domain/ports/scale.repository.port';
import { ScalesService } from './scales.service';

const ORG = 'org-1';
const SCALE_ID = 'scale-1';

function build(options: { scaleOrg?: string | null; codeOwner?: string } = {}) {
  const { scaleOrg = ORG, codeOwner } = options;
  const repository = {
    create: jest
      .fn()
      .mockImplementation((organizationId: string, dto: object) =>
        Promise.resolve({ id: SCALE_ID, organizationId, ...dto }),
      ),
    update: jest
      .fn()
      .mockImplementation((id: string, dto: object) =>
        Promise.resolve({ id, ...dto }),
      ),
    findById: jest
      .fn()
      .mockResolvedValue(
        scaleOrg === null ? null : { id: SCALE_ID, organizationId: scaleOrg },
      ),
    findByCode: jest
      .fn()
      .mockResolvedValue(codeOwner ? { id: codeOwner } : null),
    findAll: jest.fn().mockResolvedValue([]),
    remove: jest.fn().mockResolvedValue({ id: SCALE_ID }),
  };
  const service = new ScalesService(
    repository as unknown as ScaleRepositoryPort,
  );
  return { service, repository };
}

describe('ScalesService without disposal site', () => {
  describe('create', () => {
    it('creates a scale with code, name and capacity only', async () => {
      const { service, repository } = build();
      const dto: CreateScale = {
        code: 'B-01',
        name: 'Bascula 1',
        maxCapacity: 50000,
        active: true,
      };

      await service.create(ORG, dto);

      expect(repository.create).toHaveBeenCalledWith(ORG, dto);
    });

    it('throws Conflict when the code already exists', async () => {
      const { service, repository } = build({ codeOwner: 'other' });

      await expect(
        service.create(ORG, {
          code: 'B-01',
          name: 'Bascula 1',
          maxCapacity: null,
          active: true,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.create).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates a scale without disposalSiteId', async () => {
      const { service, repository } = build();
      const dto: UpdateScale = { name: 'Renombrada' };

      await service.update(SCALE_ID, ORG, dto);

      expect(repository.update).toHaveBeenCalledWith(SCALE_ID, dto);
    });

    it('throws NotFound for a scale of another organization', async () => {
      const { service, repository } = build({ scaleOrg: 'org-2' });

      await expect(
        service.update(SCALE_ID, ORG, { name: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.update).not.toHaveBeenCalled();
    });
  });
});
