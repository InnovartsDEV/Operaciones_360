import type { PrismaService } from '../../../prisma/prisma.service';
import { ClientWasteTypesAdapter } from './client-waste-types.adapter';

const ORG = 'org-1';
const CLIENT = '0198f7a2-1b2c-7d3e-8f40-aabbccddeeff';
const DATE = '2026-08-27';

function build(
  options: {
    client?: { id: string } | null;
    assignments?: { tarifaResiduo: { wasteTypeId: string } }[];
    parameters?: {
      id: string;
      code?: string;
      name: string;
      codigoRespel?: string | null;
      peligroso?: boolean;
      ordinario?: boolean;
    }[];
  } = {},
) {
  const prisma = {
    client: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          options.client === undefined ? { id: CLIENT } : options.client,
        ),
    },
    clienteTarifaResiduo: {
      findMany: jest.fn().mockResolvedValue(options.assignments ?? []),
    },
    itemType: {
      findMany: jest.fn().mockResolvedValue(options.parameters ?? []),
    },
    wasteTreatmentRule: {
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  const adapter = new ClientWasteTypesAdapter(
    prisma as unknown as PrismaService,
  );
  return { adapter, prisma };
}

describe('ClientWasteTypesAdapter', () => {
  it('returns an empty list without querying when the client id is not a UUID', async () => {
    const { adapter, prisma } = build();

    await expect(
      adapter.findAllowedWasteTypes(ORG, 'client-1', DATE),
    ).resolves.toEqual([]);
    expect(prisma.client.findFirst).not.toHaveBeenCalled();
    expect(prisma.clienteTarifaResiduo.findMany).not.toHaveBeenCalled();
  });

  it('returns an empty list when the client belongs to another organization', async () => {
    const { adapter, prisma } = build({ client: null });

    await expect(
      adapter.findAllowedWasteTypes(ORG, CLIENT, DATE),
    ).resolves.toEqual([]);
    expect(prisma.client.findFirst).toHaveBeenCalledWith({
      where: { id: CLIENT, organizationId: ORG },
      select: { id: true, wasteProfile: { select: { domiciliary: true } } },
    });
    expect(prisma.clienteTarifaResiduo.findMany).not.toHaveBeenCalled();
  });

  it('returns an empty list when no tariff yields a waste type', async () => {
    const { adapter, prisma } = build({ assignments: [] });

    await expect(
      adapter.findAllowedWasteTypes(ORG, CLIENT, DATE),
    ).resolves.toEqual([]);
    expect(prisma.itemType.findMany).not.toHaveBeenCalled();
  });

  it('filters tariffs by organization, active status, deletion and expiry', async () => {
    const { adapter, prisma } = build();
    const date = new Date('2026-08-27T00:00:00.000Z');

    await adapter.findAllowedWasteTypes(ORG, CLIENT, DATE);

    const args = (
      prisma.clienteTarifaResiduo.findMany.mock.calls as unknown[][]
    )[0][0] as {
      where: {
        clientId: string;
        AND: unknown[];
        tarifaResiduo: Record<string, unknown>;
      };
    };
    expect(args.where.clientId).toBe(CLIENT);
    expect(args.where.tarifaResiduo).toEqual({
      organizationId: ORG,
      status: 'ACTIVA',
      deletedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gte: date } }],
    });
  });

  it('bounds the client tariff assignment by its validity range', async () => {
    const { adapter, prisma } = build();
    const date = new Date('2026-08-27T00:00:00.000Z');

    await adapter.findAllowedWasteTypes(ORG, CLIENT, DATE);

    const args = (
      prisma.clienteTarifaResiduo.findMany.mock.calls as unknown[][]
    )[0][0] as {
      where: { AND: unknown[] };
    };
    expect(args.where.AND).toEqual([
      { OR: [{ validFrom: null }, { validFrom: { lte: date } }] },
      { OR: [{ validUntil: null }, { validUntil: { gte: date } }] },
    ]);
  });

  it('returns the distinct waste types sorted by name from the organization catalog', async () => {
    const { adapter, prisma } = build({
      assignments: [
        { tarifaResiduo: { wasteTypeId: 'wt-2' } },
        { tarifaResiduo: { wasteTypeId: 'wt-1' } },
        { tarifaResiduo: { wasteTypeId: 'wt-2' } },
      ],
      parameters: [
        { id: 'wt-1', code: 'ACE', name: 'Aceites' },
        { id: 'wt-2', code: 'LOD', name: 'Lodos' },
      ],
    });

    const result = await adapter.findAllowedWasteTypes(ORG, CLIENT, DATE);

    expect(prisma.itemType.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['wt-2', 'wt-1'] }, organizationId: ORG },
      select: {
        id: true,
        code: true,
        name: true,
        wasteProfile: {
          select: { respelCode: true, hazardous: true, ordinary: true },
        },
      },
      orderBy: { name: 'asc' },
    });
    expect(result).toEqual([
      {
        id: 'wt-1',
        code: 'ACE',
        name: 'Aceites',
        hazardous: false,
        ordinary: false,
        disposalSiteIds: [],
      },
      {
        id: 'wt-2',
        code: 'LOD',
        name: 'Lodos',
        hazardous: false,
        ordinary: false,
        disposalSiteIds: [],
      },
    ]);
  });

  it('drops waste types missing from the organization catalog', async () => {
    const { adapter } = build({
      assignments: [{ tarifaResiduo: { wasteTypeId: 'wt-foreign' } }],
      parameters: [],
    });

    await expect(
      adapter.findAllowedWasteTypes(ORG, CLIENT, DATE),
    ).resolves.toEqual([]);
  });
});
