import { SiesaClientsSyncService } from './siesa-clients-sync.service';
import type { SiesaClientsGatewayPort } from '../domain/ports/siesa-clients-gateway.port';
import type { ClientRepositoryPort } from '../../clients/domain/ports/client.repository.port';
import type { Client } from '../../clients/domain/entities/client.entity';
import type { SiesaClientPayload } from '../domain/entities/siesa-client.entity';
import type { SiesaConfigService } from '../infrastructure/http/siesa-config.service';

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
    daysDelinquent: 0,
    environmentalAuthorityNum: null,
    address: null,
    phone: null,
    contact: '',
    email: null,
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
    creditStatus: 'AL_DIA',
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
  ) {
    return new SiesaClientsSyncService(
      gateway as SiesaClientsGatewayPort,
      repository as ClientRepositoryPort,
      {
        clientNitField: undefined,
        clientCreditStatusField: undefined,
        clientDaysDelinquentField: undefined,
        ...config,
      } as SiesaConfigService,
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
    );
    expect(result).toHaveLength(1);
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
    );
  });

  it('does not overwrite local cartera on update when Siesa carries no cartera fields', async () => {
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

  it('maps cartera fields from the Siesa payload when configured', async () => {
    const existing = makeClient({ creditStatus: 'AL_DIA', daysDelinquent: 0 });
    const update = jest.fn().mockResolvedValue(existing);
    const payloadWithCartera = {
      ...payload,
      EstadoCartera: 'MORA',
      DiasMora: '30',
    };
    const service = makeService(
      { pullClients: jest.fn().mockResolvedValue([payloadWithCartera]) },
      { findByCode: jest.fn().mockResolvedValue(existing), update },
      {
        clientCreditStatusField: 'EstadoCartera',
        clientDaysDelinquentField: 'DiasMora',
      },
    );

    await service.pullClients('org-1');

    expect(update).toHaveBeenCalledWith(
      existing.id,
      expect.objectContaining({ creditStatus: 'MORA', daysDelinquent: 30 }),
    );
  });
});
