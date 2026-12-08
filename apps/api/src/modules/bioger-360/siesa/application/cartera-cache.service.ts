import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import type Redis from 'ioredis';
import { PrismaService } from '../../../platform/prisma/prisma.service';
import { REDIS_CLIENT } from '../../../platform/redis/redis.module';
import {
  isClientCarteraValue,
  type ClientCarteraValue,
} from '../../../tms/clients/domain/entities/client-list-filter.entity';
import type {
  ClientCarteraPort,
  ClientCarteraSnapshot,
} from '../../../tms/clients/domain/ports/client-cartera.port';
import { hasOverdueBalance } from '../domain/account-statement-cartera';
import {
  SIESA_ACCOUNT_STATEMENT_GATEWAY,
  type SiesaAccountStatementGatewayPort,
} from '../domain/ports/siesa-account-statement-gateway.port';
import { SiesaSyncHealthService } from './siesa-sync-health.service';

const CACHE_TTL_SECONDS = 60 * 60 * 24;
const WARM_CONCURRENCY = 10;
const MAX_FAILURE_RATIO = 0.5;
const READY_TIMEOUT_MS = 3000;

type ClientBasic = { id: string; code: string; isActive: boolean };

type CheckResult = {
  id: string;
  status: ClientCarteraValue;
  failed: boolean;
};

@Injectable()
export class CarteraCacheService implements OnModuleInit, ClientCarteraPort {
  private readonly logger = new Logger('App - CarteraCache');
  private readonly warming = new Set<string>();

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    @Inject(SIESA_ACCOUNT_STATEMENT_GATEWAY)
    private readonly accountStatementGateway: SiesaAccountStatementGatewayPort,
    private readonly prisma: PrismaService,
    private readonly siesaIntegration: SiesaSyncHealthService,
  ) {}

  onModuleInit(): void {
    void this.warmAllOrganizations();
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM, { timeZone: 'America/Bogota' })
  async refreshDaily(): Promise<void> {
    await this.warmAllOrganizations();
  }

  async warmAllOrganizations(): Promise<void> {
    try {
      // Solo las organizaciones con Siesa activo tienen cartera que consultar.
      const organizationIds =
        await this.siesaIntegration.enabledOrganizationIds();
      await Promise.all(organizationIds.map((id) => this.warmUp(id)));
    } catch (error) {
      this.logger.warn(
        `No se pudieron preparar las carteras: ${
          error instanceof Error ? error.message : 'error desconocido'
        }`,
      );
    }
  }

  async warmUp(organizationId: string): Promise<void> {
    if (this.warming.has(organizationId)) return;
    if (!(await this.siesaIntegration.isEnabled(organizationId))) return;
    this.warming.add(organizationId);
    try {
      const clients = await this.listClients(organizationId);
      if (clients.length === 0) return;
      const results = await this.checkAll(organizationId, clients);
      const failures = results.filter((result) => result.failed).length;
      if (failures / results.length > MAX_FAILURE_RATIO) {
        this.logger.warn(
          `Se conserva la cartera en cache de ${organizationId}: ${failures} de ${results.length} consultas a Siesa fallaron.`,
        );
        return;
      }
      await this.writeStatuses(
        organizationId,
        results.map((result) => ({ id: result.id, status: result.status })),
        results.length,
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo actualizar la cartera de ${organizationId}: ${
          error instanceof Error ? error.message : 'error desconocido'
        }`,
      );
    } finally {
      this.warming.delete(organizationId);
    }
  }

  async getSnapshot(organizationId: string): Promise<ClientCarteraSnapshot> {
    const empty: ClientCarteraSnapshot = {
      statuses: new Map<string, ClientCarteraValue>(),
      checkedAt: null,
      stale: true,
    };
    if (!this.isReady()) return empty;
    try {
      const [raw, meta] = await Promise.all([
        this.redis.hgetall(this.hashKey(organizationId)),
        this.redis.get(this.metaKey(organizationId)),
      ]);
      const statuses = new Map<string, ClientCarteraValue>();
      for (const [id, value] of Object.entries(raw ?? {})) {
        if (isClientCarteraValue(value)) statuses.set(id, value);
      }
      return {
        statuses,
        checkedAt: this.parseCheckedAt(meta),
        stale: statuses.size === 0,
      };
    } catch (error) {
      this.logger.warn(
        `No se pudo leer la cartera en cache: ${
          error instanceof Error ? error.message : 'error desconocido'
        }`,
      );
      return empty;
    }
  }

  async resolveForClients(
    organizationId: string,
    clients: { id: string; code: string }[],
  ): Promise<Map<string, ClientCarteraValue>> {
    const snapshot = await this.getSnapshot(organizationId);
    if (clients.length === 0) return snapshot.statuses;
    if (!(await this.siesaIntegration.isEnabled(organizationId))) {
      return snapshot.statuses;
    }
    const missing = clients.filter(
      (client) => !snapshot.statuses.has(client.id),
    );
    if (missing.length === 0) return snapshot.statuses;
    if (!this.isReady()) return snapshot.statuses;
    const results = await this.checkAll(organizationId, missing);
    const resolved = new Map(snapshot.statuses);
    for (const result of results) {
      resolved.set(result.id, result.status);
    }
    await this.writeStatuses(
      organizationId,
      results.map((result) => ({ id: result.id, status: result.status })),
      null,
    );
    return resolved;
  }

  private async listClients(organizationId: string): Promise<ClientBasic[]> {
    return this.prisma.client.findMany({
      where: { organizationId, deletedAt: null },
      select: { id: true, code: true, isActive: true },
    });
  }

  private async checkAll(
    organizationId: string,
    clients: { id: string; code: string }[],
  ): Promise<CheckResult[]> {
    return this.runWithConcurrency(
      clients,
      WARM_CONCURRENCY,
      async (client) => {
        try {
          const rows = await this.accountStatementGateway.pullAccountStatement(
            organizationId,
            client.code,
          );
          return {
            id: client.id,
            status: hasOverdueBalance(rows) ? 'overdue' : 'current',
            failed: false,
          };
        } catch {
          return { id: client.id, status: 'unverified' as const, failed: true };
        }
      },
    );
  }

  private async writeStatuses(
    organizationId: string,
    entries: { id: string; status: ClientCarteraValue }[],
    total: number | null,
  ): Promise<void> {
    if (entries.length === 0) return;
    if (!(await this.ensureReady())) return;
    try {
      const pipeline = this.redis.pipeline();
      for (const entry of entries) {
        pipeline.hset(this.hashKey(organizationId), entry.id, entry.status);
      }
      pipeline.expire(this.hashKey(organizationId), CACHE_TTL_SECONDS);
      const meta = {
        checkedAt: new Date().toISOString(),
        total,
      };
      pipeline.set(
        this.metaKey(organizationId),
        JSON.stringify(meta),
        'EX',
        CACHE_TTL_SECONDS,
      );
      await pipeline.exec();
    } catch (error) {
      this.logger.warn(
        `No se pudo guardar la cartera en cache: ${
          error instanceof Error ? error.message : 'error desconocido'
        }`,
      );
    }
  }

  private async runWithConcurrency<T, R>(
    items: T[],
    limit: number,
    worker: (item: T) => Promise<R>,
  ): Promise<R[]> {
    const results = new Array<R>(items.length);
    let cursor = 0;
    const runners = Array.from(
      { length: Math.min(limit, items.length) },
      async () => {
        for (;;) {
          const index = cursor;
          cursor += 1;
          if (index >= items.length) return;
          results[index] = await worker(items[index]);
        }
      },
    );
    await Promise.all(runners);
    return results;
  }

  private parseCheckedAt(meta: string | null): string | null {
    if (!meta) return null;
    try {
      const parsed = JSON.parse(meta) as { checkedAt?: string | null };
      return parsed.checkedAt ?? null;
    } catch {
      return null;
    }
  }

  private isReady(): boolean {
    return this.redis.status === 'ready';
  }

  private async ensureReady(): Promise<boolean> {
    if (this.isReady()) return true;
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        this.redis.off('ready', onReady);
        resolve(false);
      }, READY_TIMEOUT_MS);
      const onReady = () => {
        clearTimeout(timer);
        resolve(true);
      };
      this.redis.once('ready', onReady);
    });
  }

  private hashKey(organizationId: string): string {
    return `clients:cartera:${organizationId}`;
  }

  private metaKey(organizationId: string): string {
    return `clients:cartera:${organizationId}:meta`;
  }
}
