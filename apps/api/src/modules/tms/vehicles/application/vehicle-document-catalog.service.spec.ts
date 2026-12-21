import { VehicleDocumentCatalogService } from './vehicle-document-catalog.service';

function build(
  rows: unknown[],
  type: { id: string } | null = { id: 'type-1' },
) {
  const prisma = {
    parameterType: {
      findFirst: jest.fn().mockResolvedValue(type),
    },
    parameter: {
      findMany: jest.fn().mockResolvedValue(rows),
    },
  };
  const service = new VehicleDocumentCatalogService(prisma as never);
  return { service, prisma };
}

describe('VehicleDocumentCatalogService', () => {
  it('returns only active catalog entries with their attributes', async () => {
    const { service, prisma } = build([
      {
        code: 'SOAT',
        name: 'SOAT',
        active: true,
        attributes: { requiresExpiry: true, required: true },
      },
      {
        code: 'POLIZA_AMBIENTAL',
        name: 'Póliza ambiental',
        active: false,
        attributes: { requiresExpiry: true, required: true },
      },
      {
        code: 'CUSTOM',
        name: 'Documento propio',
        active: true,
        attributes: { requiresExpiry: false, required: false },
      },
    ]);

    await expect(service.findActive('org-1')).resolves.toEqual([
      {
        code: 'SOAT',
        label: 'SOAT',
        active: true,
        required: true,
        requiresExpiry: true,
      },
      {
        code: 'CUSTOM',
        label: 'Documento propio',
        active: true,
        required: false,
        requiresExpiry: false,
      },
    ]);
    expect(prisma.parameter.findMany).toHaveBeenCalledWith({
      where: {
        organizationId: 'org-1',
        parameterTypeId: 'type-1',
        deletedAt: null,
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { code: true, name: true, active: true, attributes: true },
    });
  });

  it('defaults missing attributes to required with expiry', async () => {
    const { service } = build([
      {
        code: 'CUSTOM',
        name: 'Documento propio',
        active: true,
        attributes: {},
      },
    ]);

    await expect(service.findActive('org-1')).resolves.toEqual([
      {
        code: 'CUSTOM',
        label: 'Documento propio',
        active: true,
        required: true,
        requiresExpiry: true,
      },
    ]);
  });

  it('returns an empty catalog when the system type does not exist', async () => {
    const { service, prisma } = build([], null);

    await expect(service.findActive('org-1')).resolves.toEqual([]);
    expect(prisma.parameter.findMany).not.toHaveBeenCalled();
  });
});
