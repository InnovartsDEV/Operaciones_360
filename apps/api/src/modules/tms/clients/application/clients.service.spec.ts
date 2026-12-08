import { ClientsService } from './clients.service';
import type {
  ClientCarteraPort,
  ClientCarteraSnapshot,
} from '../domain/ports/client-cartera.port';
import type {
  ClientRepositoryPort,
  ClientBasicInfo,
  ClientPage,
} from '../domain/ports/client.repository.port';
import type { MemberRepositoryPort } from '../../../core/members/domain/ports/member.repository.port';
import type { ClientPortalProvisioningPort } from '../../../bioger-360/waste-requests/domain/ports/client-portal-provisioning.port';
import type { Client } from '../domain/entities/client.entity';

function buildClient(overrides: Partial<Client> & { id: string }): Client {
  return {
    organizationId: 'org-1',
    code: `C-${overrides.id}`,
    name: `Cliente ${overrides.id}`,
    document: '900',
    documentNumber: '900',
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
    isCheckEnabled: null,
    tolerance: null,
    validationType: 0,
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

describe('ClientsService', () => {
  let repository: jest.Mocked<
    Pick<ClientRepositoryPort, 'findAll' | 'findBasicInfo'>
  >;
  let cartera: jest.Mocked<ClientCarteraPort>;
  let service: ClientsService;

  const basicInfo: ClientBasicInfo[] = [
    { id: 'c1', code: 'C1', isActive: true, siesaVerified: true },
    { id: 'c2', code: 'C2', isActive: true, siesaVerified: true },
    { id: 'c3', code: 'C3', isActive: false, siesaVerified: false },
  ];

  beforeEach(() => {
    repository = {
      findAll: jest.fn(),
      findBasicInfo: jest.fn(),
    } as unknown as jest.Mocked<ClientRepositoryPort>;
    cartera = {
      getSnapshot: jest.fn(),
      resolveForClients: jest.fn(),
      warmUp: jest.fn(),
    };
    service = new ClientsService(
      repository as unknown as ClientRepositoryPort,
      {} as MemberRepositoryPort,
      {} as ClientPortalProvisioningPort,
      cartera,
    );
  });

  it('filtra por cartera usando el cache y refleja el total', async () => {
    const snapshot: ClientCarteraSnapshot = {
      statuses: new Map([
        ['c1', 'overdue'],
        ['c2', 'current'],
      ]),
      checkedAt: '2026-01-01T00:00:00.000Z',
      stale: false,
    };
    cartera.getSnapshot.mockResolvedValue(snapshot);
    repository.findBasicInfo.mockResolvedValue(basicInfo);
    repository.findAll.mockResolvedValue({
      items: [buildClient({ id: 'c1' })],
      total: 1,
    } as ClientPage);
    cartera.resolveForClients.mockResolvedValue(snapshot.statuses);

    const result = await service.findAll('org-1', undefined, 20, 0, {
      cartera: ['overdue'],
    });

    expect(repository.findAll).toHaveBeenCalledWith('org-1', {
      search: undefined,
      limit: 20,
      offset: 0,
      status: undefined,
      ids: ['c1'],
    });
    expect(result.total).toBe(1);
    expect(result.items[0].cartera).toBe('overdue');
  });

  it('devuelve una página vacía sin consultar cuando la cartera no tiene coincidencias', async () => {
    cartera.getSnapshot.mockResolvedValue({
      statuses: new Map([['c1', 'current']]),
      checkedAt: null,
      stale: false,
    });
    repository.findBasicInfo.mockResolvedValue(basicInfo);

    const result = await service.findAll('org-1', undefined, 20, 0, {
      cartera: ['overdue'],
    });

    expect(result).toEqual({ items: [], total: 0 });
    expect(repository.findAll).not.toHaveBeenCalled();
  });

  it('trata los clientes sin dato de cartera como no verificados', async () => {
    cartera.getSnapshot.mockResolvedValue({
      statuses: new Map(),
      checkedAt: null,
      stale: true,
    });
    repository.findBasicInfo.mockResolvedValue(basicInfo);
    repository.findAll.mockResolvedValue({
      items: [buildClient({ id: 'c3' })],
      total: 1,
    } as ClientPage);
    cartera.resolveForClients.mockResolvedValue(new Map());

    const result = await service.findAll('org-1', undefined, 20, 0, {
      cartera: ['unverified'],
    });

    expect(repository.findAll).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ ids: ['c1', 'c2', 'c3'] }),
    );
    expect(result.items[0].cartera).toBe('unverified');
  });

  it('aplica el filtro de estado en la consulta', async () => {
    cartera.getSnapshot.mockResolvedValue({
      statuses: new Map(),
      checkedAt: null,
      stale: true,
    });
    repository.findAll.mockResolvedValue({ items: [], total: 0 } as ClientPage);
    cartera.resolveForClients.mockResolvedValue(new Map());

    await service.findAll('org-1', 'acme', 20, 0, { status: ['inactive'] });

    expect(repository.findAll).toHaveBeenCalledWith('org-1', {
      search: 'acme',
      limit: 20,
      offset: 0,
      status: ['inactive'],
      ids: undefined,
    });
  });

  it('calcula las facetas con conteos de estado y cartera', async () => {
    cartera.getSnapshot.mockResolvedValue({
      statuses: new Map([
        ['c1', 'overdue'],
        ['c2', 'current'],
      ]),
      checkedAt: '2026-01-01T00:00:00.000Z',
      stale: false,
    });
    repository.findBasicInfo.mockResolvedValue(basicInfo);

    const facets = await service.getFilters('org-1');

    expect(facets.status).toEqual([
      { value: 'active', count: 2 },
      { value: 'inactive', count: 1 },
    ]);
    expect(facets.cartera).toEqual([
      { value: 'overdue', count: 1 },
      { value: 'current', count: 1 },
      { value: 'unverified', count: 1 },
    ]);
    expect(facets.stale).toBe(false);
    expect(facets.checkedAt).toBe('2026-01-01T00:00:00.000Z');
  });
});
