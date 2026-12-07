import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  setTreatmentWasteTypesSchema,
  type TreatmentWasteTypeItem,
} from '@repo/shared';
import type { PrismaService } from '../../../platform/prisma/prisma.service';
import type { TreatmentRepositoryPort } from '../domain/ports/treatment.repository.port';
import { TreatmentsService } from './treatments.service';

const ORG = 'org-1';
const TREATMENT_ID = 'tr-1';
const INVALID_WASTE_MESSAGE = 'Uno o más tipos de residuo no son válidos.';
const INVALID_CELL_MESSAGE =
  'Una o más celdas de disposición no son válidas o están inactivas.';

function build(
  options: {
    treatmentOrg?: string | null;
    wasteTypeIds?: string[];
    cellCount?: number;
  } = {},
) {
  const { treatmentOrg = ORG, wasteTypeIds = ['aceite', 'lodos'] } = options;
  const reread = { id: TREATMENT_ID, wasteTypes: [] };
  const repository = {
    findById: jest
      .fn()
      .mockResolvedValue(
        treatmentOrg === null
          ? null
          : { id: TREATMENT_ID, organizationId: treatmentOrg },
      ),
    replaceWasteTypes: jest.fn().mockResolvedValue(undefined),
    findByIdWithWasteTypes: jest.fn().mockResolvedValue(reread),
  };
  const prisma = {
    itemType: {
      count: jest.fn(({ where }: { where: { id: { in: string[] } } }) =>
        Promise.resolve(
          where.id.in.filter((id) => wasteTypeIds.includes(id)).length,
        ),
      ),
    },
    location: {
      count: jest.fn().mockResolvedValue(options.cellCount ?? 0),
    },
  };
  const service = new TreatmentsService(
    repository as unknown as TreatmentRepositoryPort,
    prisma as unknown as PrismaService,
  );
  return {
    service,
    repository,
    prisma,
    reread,
  };
}

describe('TreatmentsService.setWasteTypes', () => {
  it('throws NotFound and writes nothing when the treatment belongs to another organization', async () => {
    const { service, repository, prisma } = build({ treatmentOrg: 'org-2' });

    await expect(
      service.setWasteTypes(TREATMENT_ID, ORG, [
        { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
      ]),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(repository.replaceWasteTypes).not.toHaveBeenCalled();
    expect(prisma.location.count).not.toHaveBeenCalled();
  });

  it('throws NotFound when the treatment does not exist', async () => {
    const { service, repository } = build({ treatmentOrg: null });

    await expect(
      service.setWasteTypes(TREATMENT_ID, ORG, []),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(repository.replaceWasteTypes).not.toHaveBeenCalled();
  });

  it('rejects a waste type outside the catalog with 400 and writes nothing', async () => {
    const { service, repository, prisma } = build({
      wasteTypeIds: ['aceite'],
    });
    const items: TreatmentWasteTypeItem[] = [
      { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
      { wasteTypeId: 'fuera-catalogo', disposalSiteId: 'celda-02' },
    ];

    await expect(
      service.setWasteTypes(TREATMENT_ID, ORG, items),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.setWasteTypes(TREATMENT_ID, ORG, items),
    ).rejects.toThrow(INVALID_WASTE_MESSAGE);
    expect(prisma.itemType.count).toHaveBeenCalled();
    expect(prisma.location.count).not.toHaveBeenCalled();
    expect(repository.replaceWasteTypes).not.toHaveBeenCalled();
  });

  it('rejects every waste type when the organization has no waste type catalog', async () => {
    const { service, repository } = build({ wasteTypeIds: [] });

    await expect(
      service.setWasteTypes(TREATMENT_ID, ORG, [
        { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
      ]),
    ).rejects.toThrow(INVALID_WASTE_MESSAGE);

    expect(repository.replaceWasteTypes).not.toHaveBeenCalled();
  });

  it.each(['belongs to another organization', 'is inactive', 'is deleted'])(
    'rejects with 400 and writes nothing when a cell %s (count mismatch)',
    async () => {
      const { service, repository, prisma } = build({ cellCount: 1 });
      const items: TreatmentWasteTypeItem[] = [
        { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
        { wasteTypeId: 'lodos', disposalSiteId: 'celda-ajena' },
      ];

      await expect(
        service.setWasteTypes(TREATMENT_ID, ORG, items),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.setWasteTypes(TREATMENT_ID, ORG, items),
      ).rejects.toThrow(INVALID_CELL_MESSAGE);
      expect(prisma.location.count).toHaveBeenCalledWith({
        where: {
          id: { in: ['celda-04', 'celda-ajena'] },
          organizationId: ORG,
          kind: 'FACILITY',
          deletedAt: null,
          active: true,
        },
      });
      expect(repository.replaceWasteTypes).not.toHaveBeenCalled();
    },
  );

  it('counts a cell repeated in two rows once and passes', async () => {
    const { service, repository, prisma } = build({ cellCount: 1 });
    const items: TreatmentWasteTypeItem[] = [
      { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
      { wasteTypeId: 'lodos', disposalSiteId: 'celda-04' },
    ];

    await expect(
      service.setWasteTypes(TREATMENT_ID, ORG, items),
    ).resolves.toBeDefined();

    expect(prisma.location.count).toHaveBeenCalledWith({
      where: {
        id: { in: ['celda-04'] },
        organizationId: ORG,
        kind: 'FACILITY',
        deletedAt: null,
        active: true,
      },
    });
    expect(repository.replaceWasteTypes).toHaveBeenCalledWith(
      TREATMENT_ID,
      items,
    );
  });

  it('replaces with the exact items and returns the re-read treatment', async () => {
    const { service, repository, prisma, reread } = build({ cellCount: 2 });
    const items: TreatmentWasteTypeItem[] = [
      { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
      { wasteTypeId: 'lodos', disposalSiteId: 'celda-02' },
    ];

    const result = await service.setWasteTypes(TREATMENT_ID, ORG, items);

    expect(prisma.location.count).toHaveBeenCalledWith({
      where: {
        id: { in: ['celda-04', 'celda-02'] },
        organizationId: ORG,
        kind: 'FACILITY',
        deletedAt: null,
        active: true,
      },
    });
    expect(repository.replaceWasteTypes).toHaveBeenCalledTimes(1);
    expect(repository.replaceWasteTypes).toHaveBeenCalledWith(
      TREATMENT_ID,
      items,
    );
    expect(repository.findByIdWithWasteTypes).toHaveBeenCalledWith(
      TREATMENT_ID,
    );
    expect(result).toBe(reread);
  });

  it('with empty items skips validation queries and replaces with [] to remove everything', async () => {
    const { service, repository, prisma } = build();

    await service.setWasteTypes(TREATMENT_ID, ORG, []);

    expect(prisma.itemType.count).not.toHaveBeenCalled();
    expect(prisma.location.count).not.toHaveBeenCalled();
    expect(repository.replaceWasteTypes).toHaveBeenCalledWith(TREATMENT_ID, []);
  });

  it('throws NotFound when the treatment disappears before the re-read', async () => {
    const { service, repository } = build();
    repository.findByIdWithWasteTypes.mockResolvedValue(null);

    await expect(
      service.setWasteTypes(TREATMENT_ID, ORG, []),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('setTreatmentWasteTypesSchema', () => {
  it('flags a repeated waste type at the second row', () => {
    const result = setTreatmentWasteTypesSchema.safeParse({
      items: [
        { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
        { wasteTypeId: 'aceite', disposalSiteId: 'celda-02' },
      ],
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find(
      (i) => i.message === 'El tipo de residuo está repetido.',
    );
    expect(issue?.path).toEqual(['items', 1, 'wasteTypeId']);
  });

  it('requires the disposal site on every row', () => {
    const result = setTreatmentWasteTypesSchema.safeParse({
      items: [{ wasteTypeId: 'aceite' }],
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    const issue = result.error.issues.find((i) =>
      i.path.join('.').endsWith('disposalSiteId'),
    );
    expect(issue?.path).toEqual(['items', 0, 'disposalSiteId']);
  });

  it('rejects an empty disposal site with the selection message', () => {
    const result = setTreatmentWasteTypesSchema.safeParse({
      items: [{ wasteTypeId: 'aceite', disposalSiteId: '' }],
    });

    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues[0].message).toBe(
      'Selecciona la celda de disposición.',
    );
  });

  it('accepts distinct waste types and an empty list', () => {
    expect(
      setTreatmentWasteTypesSchema.safeParse({
        items: [
          { wasteTypeId: 'aceite', disposalSiteId: 'celda-04' },
          { wasteTypeId: 'lodos', disposalSiteId: 'celda-04' },
        ],
      }).success,
    ).toBe(true);
    expect(setTreatmentWasteTypesSchema.safeParse({ items: [] }).success).toBe(
      true,
    );
  });
});
