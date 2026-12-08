import { LocalCarteraCheckAdapter } from './local-cartera-check.adapter';
import type { ClientRepositoryPort } from '../../../../tms/clients/domain/ports/client.repository.port';
import type { Client } from '../../../../tms/clients/domain/entities/client.entity';
import type { SiesaSyncHealthService } from '../../../../bioger-360/siesa/application/siesa-sync-health.service';
import type { SiesaAccountStatementGatewayPort } from '../../../../bioger-360/siesa/domain/ports/siesa-account-statement-gateway.port';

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

function makeAdapter(
  repository: Partial<ClientRepositoryPort>,
  accountStatement: Partial<SiesaAccountStatementGatewayPort>,
  syncHealth: Partial<SiesaSyncHealthService> = {},
) {
  return new LocalCarteraCheckAdapter(
    repository as ClientRepositoryPort,
    {
      pullAccountStatement: jest.fn().mockResolvedValue([]),
      ...accountStatement,
    } as SiesaAccountStatementGatewayPort,
    {
      isEnabled: jest.fn().mockResolvedValue(true),
      ...syncHealth,
      isCreditCheckActive:
        syncHealth.isCreditCheckActive ??
        (syncHealth.isEnabled as SiesaSyncHealthService['isEnabled']) ??
        jest.fn().mockResolvedValue(true),
    } as SiesaSyncHealthService,
  );
}

describe('LocalCarteraCheckAdapter sin Siesa activo', () => {
  it('answers from the local client without calling Siesa or failing', async () => {
    const pullAccountStatement = jest.fn();
    const adapter = makeAdapter(
      {
        findByDocumentNumber: jest
          .fn()
          .mockResolvedValue({ id: 'client-1', code: 'C-1' }),
      },
      { pullAccountStatement },
      { isEnabled: jest.fn().mockResolvedValue(false) },
    );

    const result = await adapter.check('org-new', '900123456');

    expect(result).toEqual({
      found: true,
      hasOverdue: false,
      clientId: 'client-1',
      checkFailed: false,
    });
    expect(pullAccountStatement).not.toHaveBeenCalled();
  });

  it('treats an unknown document as a new client without a failed check', async () => {
    const adapter = makeAdapter(
      { findByDocumentNumber: jest.fn().mockResolvedValue(null) },
      {},
      { isEnabled: jest.fn().mockResolvedValue(false) },
    );

    const result = await adapter.check('org-new', '900123456');

    expect(result).toEqual({
      found: false,
      hasOverdue: false,
      clientId: null,
      checkFailed: false,
    });
  });
});

describe('LocalCarteraCheckAdapter', () => {
  it('queries the Siesa account statement live using the client code when the client exists locally', async () => {
    const pullAccountStatement = jest.fn().mockResolvedValue([]);
    const adapter = makeAdapter(
      {
        findByDocumentNumber: jest
          .fn()
          .mockResolvedValue(makeClient({ code: 'SIESA-1' })),
      },
      { pullAccountStatement },
    );

    const result = await adapter.check('org-1', '900123456');

    expect(pullAccountStatement).toHaveBeenCalledWith('org-1', 'SIESA-1');
    expect(result).toEqual({
      found: true,
      hasOverdue: false,
      clientId: 'client-1',
      checkFailed: false,
    });
  });

  it('flags hasOverdue when the account statement has a row with pending balance and days overdue', async () => {
    const adapter = makeAdapter(
      { findByDocumentNumber: jest.fn().mockResolvedValue(makeClient()) },
      {
        pullAccountStatement: jest.fn().mockResolvedValue([
          {
            factura: 'FEP-1',
            NumeroFactura: 1,
            fecha: '20251008',
            fechavcto: '20251107',
            diasvencidos: 279,
            saldo: 644832,
          },
        ]),
      },
    );

    const result = await adapter.check('org-1', '900123456');

    expect(result.hasOverdue).toBe(true);
  });

  it('does not flag hasOverdue for rows with no pending balance even if past due date', async () => {
    const adapter = makeAdapter(
      { findByDocumentNumber: jest.fn().mockResolvedValue(makeClient()) },
      {
        pullAccountStatement: jest.fn().mockResolvedValue([
          {
            factura: 'FEP-1',
            NumeroFactura: 1,
            fecha: '20251008',
            fechavcto: '20251107',
            diasvencidos: 279,
            saldo: 0,
          },
        ]),
      },
    );

    const result = await adapter.check('org-1', '900123456');

    expect(result.hasOverdue).toBe(false);
  });

  it('flags checkFailed instead of failing when the live account statement query errors for a known client', async () => {
    const adapter = makeAdapter(
      { findByDocumentNumber: jest.fn().mockResolvedValue(makeClient()) },
      {
        pullAccountStatement: jest
          .fn()
          .mockRejectedValue(new Error('Siesa timeout')),
      },
    );

    const result = await adapter.check('org-1', '900123456');

    expect(result).toEqual({
      found: true,
      hasOverdue: false,
      clientId: 'client-1',
      checkFailed: true,
    });
  });

  it('treats an unmatched document as a genuinely new client when Siesa sync is healthy', async () => {
    const adapter = makeAdapter(
      { findByDocumentNumber: jest.fn().mockResolvedValue(null) },
      {},
      {
        getHealth: jest.fn().mockResolvedValue({
          isHealthy: true,
          lastSyncSuccessAt: new Date(),
          lastSyncError: null,
        }),
      },
    );

    const result = await adapter.check('org-1', '900123456');

    expect(result).toEqual({
      found: false,
      hasOverdue: false,
      clientId: null,
      checkFailed: false,
    });
  });

  it('flags checkFailed instead of isNewClient when an unmatched document coincides with an unhealthy Siesa sync', async () => {
    const adapter = makeAdapter(
      { findByDocumentNumber: jest.fn().mockResolvedValue(null) },
      {},
      {
        getHealth: jest.fn().mockResolvedValue({
          isHealthy: false,
          lastSyncSuccessAt: null,
          lastSyncError: 'timeout',
        }),
      },
    );

    const result = await adapter.check('org-1', '900123456');

    expect(result).toEqual({
      found: false,
      hasOverdue: false,
      clientId: null,
      checkFailed: true,
    });
  });

  it('reuses the cached result for the same org/document within the TTL', async () => {
    const findByDocumentNumber = jest
      .fn()
      .mockResolvedValue(makeClient({ code: 'SIESA-1' }));
    const pullAccountStatement = jest.fn().mockResolvedValue([]);
    const adapter = makeAdapter(
      { findByDocumentNumber },
      { pullAccountStatement },
    );

    await adapter.check('org-1', '900123456');
    await adapter.check('org-1', '900123456');

    expect(findByDocumentNumber).toHaveBeenCalledTimes(1);
    expect(pullAccountStatement).toHaveBeenCalledTimes(1);
  });

  it('bypasses the cache and re-queries Siesa when fresh: true is passed', async () => {
    const findByDocumentNumber = jest
      .fn()
      .mockResolvedValue(makeClient({ code: 'SIESA-1' }));
    const pullAccountStatement = jest.fn().mockResolvedValue([]);
    const adapter = makeAdapter(
      { findByDocumentNumber },
      { pullAccountStatement },
    );

    await adapter.check('org-1', '900123456');
    await adapter.check('org-1', '900123456', { fresh: true });

    expect(pullAccountStatement).toHaveBeenCalledTimes(2);
  });

  it('does not cache a failed check, so the next call retries against Siesa', async () => {
    const pullAccountStatement = jest
      .fn()
      .mockRejectedValueOnce(new Error('Siesa timeout'))
      .mockResolvedValueOnce([]);
    const adapter = makeAdapter(
      { findByDocumentNumber: jest.fn().mockResolvedValue(makeClient()) },
      { pullAccountStatement },
    );

    const first = await adapter.check('org-1', '900123456');
    expect(first.checkFailed).toBe(true);

    const second = await adapter.check('org-1', '900123456');
    expect(second.checkFailed).toBe(false);
    expect(pullAccountStatement).toHaveBeenCalledTimes(2);
  });
});
