import { BadRequestException, NotFoundException } from '@nestjs/common';
import { SiesaAccountStatementService } from './siesa-account-statement.service';
import {
  SIESA_NOT_ENABLED_MESSAGE,
  type SiesaSyncHealthService,
} from './siesa-sync-health.service';
import type { ClientRepositoryPort } from '../../../tms/clients/domain/ports/client.repository.port';
import type { SiesaAccountStatementGatewayPort } from '../domain/ports/siesa-account-statement-gateway.port';

const ORG_ID = 'org-1';
const CLIENT_ID = 'client-1';

function makeService(options: {
  client?: { id: string; code: string; organizationId: string } | null;
  pull?: jest.Mock;
  siesaEnabled?: boolean;
}) {
  const client =
    options.client === undefined
      ? { id: CLIENT_ID, code: 'C-001', organizationId: ORG_ID }
      : options.client;
  const findById = jest.fn().mockResolvedValue(client);
  const pull = options.pull ?? jest.fn().mockResolvedValue([]);
  const enabled = options.siesaEnabled ?? true;
  const siesaIntegration = {
    isEnabled: jest.fn().mockResolvedValue(enabled),
    assertEnabled: jest.fn(() =>
      enabled
        ? Promise.resolve()
        : Promise.reject(new BadRequestException(SIESA_NOT_ENABLED_MESSAGE)),
    ),
  };
  const service = new SiesaAccountStatementService(
    {
      pullAccountStatement: pull,
    } as unknown as SiesaAccountStatementGatewayPort,
    { findById } as unknown as ClientRepositoryPort,
    siesaIntegration as unknown as SiesaSyncHealthService,
  );
  return { service, pull };
}

describe('SiesaAccountStatementService sin Siesa activo', () => {
  it('reports the client up to date without calling Siesa', async () => {
    const { service, pull } = makeService({ siesaEnabled: false });

    const result = await service.carteraStatusForClient(ORG_ID, CLIENT_ID);

    expect(result).toEqual({ hasOverdue: false, checkFailed: false });
    expect(pull).not.toHaveBeenCalled();
  });

  it('rejects the account statement request', async () => {
    const { service, pull } = makeService({ siesaEnabled: false });

    await expect(service.forClient(ORG_ID, CLIENT_ID)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(pull).not.toHaveBeenCalled();
  });
});

describe('SiesaAccountStatementService.carteraStatusForClient', () => {
  it('reports overdue when a row has positive balance and overdue days', async () => {
    const { service, pull } = makeService({
      pull: jest.fn().mockResolvedValue([{ saldo: 1000, diasvencidos: 12 }]),
    });

    const result = await service.carteraStatusForClient(ORG_ID, CLIENT_ID);

    expect(result).toEqual({ hasOverdue: true, checkFailed: false });
    expect(pull).toHaveBeenCalledWith(ORG_ID, 'C-001');
  });

  it('reports up to date when no row is overdue', async () => {
    const { service } = makeService({
      pull: jest.fn().mockResolvedValue([
        { saldo: 1000, diasvencidos: 0 },
        { saldo: 0, diasvencidos: 30 },
      ]),
    });

    const result = await service.carteraStatusForClient(ORG_ID, CLIENT_ID);

    expect(result).toEqual({ hasOverdue: false, checkFailed: false });
  });

  it('reports a failed check when Siesa throws', async () => {
    const { service } = makeService({
      pull: jest.fn().mockRejectedValue(new Error('siesa down')),
    });

    const result = await service.carteraStatusForClient(ORG_ID, CLIENT_ID);

    expect(result).toEqual({ hasOverdue: false, checkFailed: true });
  });

  it('throws NotFound when the client does not exist', async () => {
    const { service } = makeService({ client: null });

    await expect(
      service.carteraStatusForClient(ORG_ID, CLIENT_ID),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws NotFound when the client belongs to another organization', async () => {
    const { service, pull } = makeService({
      client: { id: CLIENT_ID, code: 'C-001', organizationId: 'org-2' },
    });

    await expect(
      service.carteraStatusForClient(ORG_ID, CLIENT_ID),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(pull).not.toHaveBeenCalled();
  });

  it('does not expose statement rows in the result', async () => {
    const { service } = makeService({
      pull: jest
        .fn()
        .mockResolvedValue([{ saldo: 500, diasvencidos: 5, factura: 'F-1' }]),
    });

    const result = await service.carteraStatusForClient(ORG_ID, CLIENT_ID);

    expect(Object.keys(result).sort()).toEqual(['checkFailed', 'hasOverdue']);
  });
});
