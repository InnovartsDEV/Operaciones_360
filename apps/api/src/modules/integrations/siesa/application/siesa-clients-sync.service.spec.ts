import { BadRequestException } from '@nestjs/common';
import { SiesaClientsSyncService } from './siesa-clients-sync.service';
import type { SiesaSyncHealthService } from './siesa-sync-health.service';
import type { SiesaClientsGatewayPort } from '../domain/ports/siesa-clients-gateway.port';
import type { ClientRepositoryPort } from '../../../tms/clients/domain/ports/client.repository.port';
import type { Client } from '../../../tms/clients/domain/entities/client.entity';
import type { SiesaClientPayload } from '../domain/entities/siesa-client.entity';
import type { SiesaConfigService } from '../infrastructure/http/siesa-config.service';
import type { PrismaService } from '../../../platform/prisma/prisma.service';
import type { WasteRequestRevalidationPort } from '../../../pom/waste-requests/domain/ports/waste-request-revalidation.port';

function makeClient(overrides: Partial<Client> = {}): Client {
  return {
    id: 'client-1',
    organizationId: 'org-1',
    code: '1',
    name: 'Existing',
    document: '1',
    documentNumber: '1',
    isActive: true,
    isBusinessAgent: false,
    legalRepresentative: null,
    legalRepresentativeDocument: null,
    legalRepresentativeDocumentPlace: null,
    daysDelinquent: 0,
    environmentalAuthorityNum: null,
    address: null,
    phone: null,
    contact: '',
    email: null,
    billingEmail: null,
    economicActivity: '',
    admissionDate: '',
    city: '',
    deparment: '',
    country: '',
    domiciliary: false,
    idAssignedMember: null,
    isShip: false,
    isRouteSheet: false,
    isCheckEnabled: true,
    tolerance: 0,
    validationType: 1,
    isHospital: false,
    requiresExitWeighing: true,
    creditStatus: 'AL_DIA',
    siesaVerified: true,
    creditStudyStatus: null,
    creditLimit: null,
    creditStudyReason: null,
    creditStudyAt: null,
    creditStudyBy: null,
    allowOverdueCarteraActions: false,
    overdueCarteraActionsReason: null,
    overdueCarteraActionsAt: null,
    overdueCarteraActionsBy: null,
    deletedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('SiesaClientsSyncService', () => {
  const payload: SiesaClientPayload = {
    id: '1',
    cliente: 'USUARIOS BOLIVAR',
    ActividadEconomica: '    ',
    FechaIngreso: '20190930',
    contacto: '',
    telefono: '',
    email: '',
    direccion: '',
    ciudad: 'CARTAGENA DE INDIAS',
    departamento: 'Bolívar',
    pais: 'Colombia',
  };

  function makeService(
    gateway: Partial<SiesaClientsGatewayPort>,
    repository: Partial<ClientRepositoryPort>,
    config: Partial<SiesaConfigService> = {},
    syncHealth: Partial<SiesaSyncHealthService> = {},
    prisma: Partial<PrismaService> = {},
    wasteRequestsService: Partial<WasteRequestRevalidationPort> = {},
  ) {
    return new SiesaClientsSyncService(
      gateway as SiesaClientsGatewayPort,
      {
        findByDocumentNumber: jest.fn().mockResolvedValue(null),
        ...repository,
      } as ClientRepositoryPort,
      {
        forOrganization: jest
          .fn()
          .mockResolvedValue({ clientNitField: undefined }),
        ...config,
      } as unknown as SiesaConfigService,
      {
        // Siesa activo para la organización, como Bioger hoy.
        assertEnabled: jest.fn().mockResolvedValue(undefined),
        recordSuccess: jest.fn().mockResolvedValue(undefined),
        recordFailure: jest.fn().mockResolvedValue(undefined),
        ...syncHealth,
      } as SiesaSyncHealthService,
      {
        order: { findMany: jest.fn().mockResolvedValue([]) },
        ...prisma,
      } as unknown as PrismaService,
      {
        revalidateClient: jest.fn().mockResolvedValue(undefined),
        ...wasteRequestsService,
      } as unknown as WasteRequestRevalidationPort,
    );
  }

  it('creates a local client when no client matches the Siesa id', async () => {
    const create = jest.fn().mockResolvedValue(makeClient());
    const service = makeService(
      { pullClients: jest.fn().mockResolvedValue([payload]) },
      { findByCode: jest.fn().mockResolvedValue(null), create },
    );

    const result = await service.pullClients('org-1');

    expect(create).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({
        code: '1',
        name: 'USUARIOS BOLIVAR',
        city: 'CARTAGENA DE INDIAS',
        country: 'Colombia',
      }),
      { siesaVerified: true },
    );
    expect(result).toHaveLength(1);
  });

  it('leaves cartera on the schema defaults on create (up to date, no client-list field carries it)', async () => {
    const create: jest.MockedFunction<ClientRepositoryPort['create']> = jest
      .fn()
      .mockResolvedValue(makeClient());
    const service = makeService(
      { pullClients: jest.fn().mockResolvedValue([payload]) },
      { findByCode: jest.fn().mockResolvedValue(null), create },
    );

    await service.pullClients('org-1');

    const [, dto] = create.mock.calls[0];
    expect(dto).toEqual(
      expect.objectContaining({ creditStatus: 'AL_DIA', daysDelinquent: 0 }),
    );
  });

  it('updates the existing local client when the Siesa id already matches one', async () => {
    const existing = makeClient();
    const update = jest
      .fn()
      .mockResolvedValue(makeClient({ name: 'USUARIOS BOLIVAR' }));
    const service = makeService(
      { pullClients: jest.fn().mockResolvedValue([payload]) },
      { findByCode: jest.fn().mockResolvedValue(existing), update },
    );

    await service.pullClients('org-1');

    expect(update).toHaveBeenCalledWith(
      existing.id,
      expect.objectContaining({ name: 'USUARIOS BOLIVAR' }),
      { siesaVerified: true },
    );
  });

  it('does not overwrite cartera fields on update (cartera is checked live, not synced)', async () => {
    const existing = makeClient({ creditStatus: 'MORA', daysDelinquent: 45 });
    const update: jest.MockedFunction<ClientRepositoryPort['update']> = jest
      .fn()
      .mockResolvedValue(existing);
    const service = makeService(
      { pullClients: jest.fn().mockResolvedValue([payload]) },
      { findByCode: jest.fn().mockResolvedValue(existing), update },
    );

    await service.pullClients('org-1');

    const [, dto] = update.mock.calls[0];
    expect(dto).not.toHaveProperty('creditStatus');
    expect(dto).not.toHaveProperty('daysDelinquent');
  });

  it('records sync success once Siesa responds', async () => {
    const recordSuccess = jest.fn().mockResolvedValue(undefined);
    const service = makeService(
      { pullClients: jest.fn().mockResolvedValue([payload]) },
      {
        findByCode: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(makeClient()),
      },
      {},
      { recordSuccess },
    );

    await service.pullClients('org-1');

    expect(recordSuccess).toHaveBeenCalledTimes(1);
  });

  it('records sync failure and rethrows when Siesa does not respond', async () => {
    const recordFailure = jest.fn().mockResolvedValue(undefined);
    const error = new Error('Siesa timeout');
    const service = makeService(
      { pullClients: jest.fn().mockRejectedValue(error) },
      {},
      {},
      { recordFailure },
    );

    await expect(service.pullClients('org-1')).rejects.toThrow('Siesa timeout');
    expect(recordFailure).toHaveBeenCalledWith('org-1', 'Siesa timeout');
  });

  it('does not call Siesa for an organization without the integration', async () => {
    const pullClients = jest.fn();
    const service = makeService(
      { pullClients },
      {},
      {},
      {
        assertEnabled: jest
          .fn()
          .mockRejectedValue(new BadRequestException('Siesa no activo')),
      },
    );

    await expect(service.pullClients('org-new')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(pullClients).not.toHaveBeenCalled();
  });

  it('skips a client that fails to upsert (e.g. duplicate document number) without blocking the rest', async () => {
    const okPayload = { ...payload, id: '2', cliente: 'OTRO CLIENTE' };
    const create = jest
      .fn()
      .mockRejectedValueOnce(new Error('Unique constraint failed'))
      .mockResolvedValueOnce(makeClient({ id: 'client-2', code: '2' }));
    const service = makeService(
      { pullClients: jest.fn().mockResolvedValue([payload, okPayload]) },
      { findByCode: jest.fn().mockResolvedValue(null), create },
    );

    const result = await service.pullClients('org-1');

    expect(create).toHaveBeenCalledTimes(2);
    expect(result).toHaveLength(1);
    expect(result[0].code).toBe('2');
  });

  it('verifies an unverified local client matched by document number and revalidates its blocked requests', async () => {
    const findMany = jest
      .fn<Promise<Array<{ id: string }>>, unknown[]>()
      .mockResolvedValue([{ id: 'wr-1' }]);
    const revalidateClient = jest.fn().mockResolvedValue(undefined);
    const update = jest.fn().mockResolvedValue(makeClient());
    const service = makeService(
      { pullClients: jest.fn().mockResolvedValue([payload]) },
      {
        findByCode: jest.fn().mockResolvedValue(null),
        findByDocumentNumber: jest
          .fn()
          .mockResolvedValue(makeClient({ code: '900', siesaVerified: false })),
        update,
      },
      {},
      {},
      { order: { findMany } } as unknown as Partial<PrismaService>,
      { revalidateClient },
    );

    await service.pullClients('org-1');

    expect(update).toHaveBeenCalledWith(
      'client-1',
      expect.objectContaining({ code: '1' }),
      { siesaVerified: true },
    );

    const [findManyArgs] = findMany.mock.calls[0];
    const where = (findManyArgs as { where: Record<string, unknown> }).where;
    expect(where).toEqual(
      expect.objectContaining({
        organizationId: 'org-1',
        workflowState: {
          outgoing: { some: { action: 'ERP_CLIENT_CREATED' } },
        },
        clientId: { in: ['client-1'] },
      }),
    );
    expect(revalidateClient).toHaveBeenCalledWith(
      'wr-1',
      'org-1',
      null,
      'siesa-sync',
    );
  });

  it('does not blow up the sync when a revalidation fails', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'wr-1' }]);
    const revalidateClient = jest.fn().mockRejectedValue(new Error('boom'));
    const service = makeService(
      { pullClients: jest.fn().mockResolvedValue([payload]) },
      {
        findByCode: jest
          .fn()
          .mockResolvedValue(makeClient({ siesaVerified: false })),
        update: jest.fn().mockResolvedValue(makeClient()),
      },
      {},
      {},
      { order: { findMany } } as unknown as Partial<PrismaService>,
      { revalidateClient },
    );

    await expect(service.pullClients('org-1')).resolves.toHaveLength(1);
  });
});
