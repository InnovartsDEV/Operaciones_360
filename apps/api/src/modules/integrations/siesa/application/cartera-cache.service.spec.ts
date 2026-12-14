import { CarteraCacheService } from './cartera-cache.service';
import type { SiesaAccountStatementRow } from '../domain/entities/siesa-account-statement.entity';
import type { SiesaAccountStatementGatewayPort } from '../domain/ports/siesa-account-statement-gateway.port';
import type { PrismaService } from '../../../platform/prisma/prisma.service';
import type { SiesaSyncHealthService } from './siesa-sync-health.service';

class FakePipeline {
  constructor(private readonly redis: FakeRedis) {}

  hset(key: string, field: string, value: string): this {
    this.redis.hashes.get(key)?.set(field, value);
    return this;
  }

  expire(): this {
    return this;
  }

  set(key: string, value: string): this {
    this.redis.strings.set(key, value);
    return this;
  }

  exec(): [] {
    return [];
  }
}

class FakeRedis {
  status = 'ready';
  hashes = new Map<string, Map<string, string>>();
  strings = new Map<string, string>();

  on(): this {
    return this;
  }

  once(): this {
    return this;
  }

  off(): this {
    return this;
  }

  pipeline(): FakePipeline {
    return new FakePipeline(this);
  }

  hgetall(key: string): Record<string, string> {
    return Object.fromEntries(
      this.hashes.get(key) ?? new Map<string, string>(),
    );
  }

  get(key: string): string | null {
    return this.strings.get(key) ?? null;
  }
}

function overdueRow(): SiesaAccountStatementRow {
  return {
    factura: 'F-1',
    NumeroFactura: 1,
    fecha: '2026-01-01',
    fechavcto: '2026-01-01',
    diasvencidos: 30,
    saldo: 500000,
  };
}

function alDiaRow(): SiesaAccountStatementRow {
  return {
    factura: 'F-2',
    NumeroFactura: 2,
    fecha: '2026-01-01',
    fechavcto: '2026-01-01',
    diasvencidos: 0,
    saldo: 0,
  };
}

describe('CarteraCacheService', () => {
  let redis: FakeRedis;
  let pullAccountStatement: jest.Mock;
  let prisma: { client: { findMany: jest.Mock; groupBy: jest.Mock } };
  let siesaIntegration: {
    isEnabled: jest.Mock;
    enabledOrganizationIds: jest.Mock;
  };
  let service: CarteraCacheService;

  beforeEach(() => {
    redis = new FakeRedis();
    redis.hashes.set('clients:cartera:org-1', new Map<string, string>());
    pullAccountStatement = jest.fn();
    const gateway = {
      pullAccountStatement,
    } as unknown as SiesaAccountStatementGatewayPort;
    prisma = {
      client: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'c1', code: 'C1', isActive: true },
          { id: 'c2', code: 'C2', isActive: true },
        ]),
        groupBy: jest.fn().mockResolvedValue([{ organizationId: 'org-1' }]),
      },
    };
    // Siesa activo para org-1, como Bioger hoy.
    siesaIntegration = {
      isEnabled: jest.fn((orgId: string) => Promise.resolve(orgId === 'org-1')),
      enabledOrganizationIds: jest.fn().mockResolvedValue(['org-1']),
    };
    service = new CarteraCacheService(
      redis as never,
      gateway,
      prisma as unknown as PrismaService,
      siesaIntegration as unknown as SiesaSyncHealthService,
    );
  });

  it('no consulta Siesa para una organización que no lo tiene activo', async () => {
    await service.warmUp('org-sin-siesa');
    const statuses = await service.resolveForClients('org-sin-siesa', [
      { id: 'c1', code: 'C1' },
    ]);

    expect(pullAccountStatement).not.toHaveBeenCalled();
    expect(statuses.size).toBe(0);
  });

  it('al preparar todas las carteras solo recorre las organizaciones con Siesa', async () => {
    pullAccountStatement.mockResolvedValue([alDiaRow()]);

    await service.warmAllOrganizations();

    expect(siesaIntegration.enabledOrganizationIds).toHaveBeenCalled();
    const calls = prisma.client.findMany.mock.calls as [
      { where: { organizationId: string } },
    ][];
    expect(calls.map(([args]) => args.where.organizationId)).toEqual(['org-1']);
  });

  it('guarda la cartera consultada en Siesa y la vuelve a leer', async () => {
    pullAccountStatement.mockImplementation(
      (_organizationId: string, code: string) =>
        Promise.resolve(code === 'C1' ? [overdueRow()] : [alDiaRow()]),
    );

    await service.warmUp('org-1');

    const snapshot = await service.getSnapshot('org-1');
    expect(snapshot.statuses.get('c1')).toBe('overdue');
    expect(snapshot.statuses.get('c2')).toBe('current');
    expect(snapshot.stale).toBe(false);
    expect(snapshot.checkedAt).not.toBeNull();
  });

  it('no reemplaza la cache cuando fallan demasiadas consultas', async () => {
    redis.hashes.get('clients:cartera:org-1')!.set('c1', 'current');
    pullAccountStatement.mockRejectedValue(new Error('siesa caído'));

    await service.warmUp('org-1');

    const snapshot = await service.getSnapshot('org-1');
    expect(snapshot.statuses.get('c1')).toBe('current');
  });

  it('resuelve en vivo los clientes que no están en la cache', async () => {
    pullAccountStatement.mockResolvedValue([overdueRow()]);

    const statuses = await service.resolveForClients('org-1', [
      { id: 'c1', code: 'C1' },
    ]);

    expect(statuses.get('c1')).toBe('overdue');
    expect(pullAccountStatement.mock.calls).toContainEqual(['org-1', 'C1']);
  });

  it('degrada a vacío cuando redis no está disponible', async () => {
    redis.status = 'end';

    const snapshot = await service.getSnapshot('org-1');

    expect(snapshot.statuses.size).toBe(0);
    expect(snapshot.stale).toBe(true);
  });
});
