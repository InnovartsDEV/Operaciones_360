import { Inject, Injectable } from '@nestjs/common';
import { normalizeDocumentNumber } from '@repo/shared';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../../clients/domain/ports/client.repository.port';
import { SiesaSyncHealthService } from '../../../siesa/application/siesa-sync-health.service';
import {
  SIESA_ACCOUNT_STATEMENT_GATEWAY,
  type SiesaAccountStatementGatewayPort,
} from '../../../siesa/domain/ports/siesa-account-statement-gateway.port';
import { hasOverdueBalance } from '../../../siesa/domain/account-statement-cartera';
import type {
  CarteraCheckOptions,
  CarteraCheckPort,
  CarteraCheckResult,
} from '../../domain/ports/cartera-check.port';

const CARTERA_CACHE_TTL_MS = 2 * 60 * 1000;

type CacheEntry = {
  expiresAt: number;
  promise: Promise<CarteraCheckResult>;
};

@Injectable()
export class LocalCarteraCheckAdapter implements CarteraCheckPort {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
    @Inject(SIESA_ACCOUNT_STATEMENT_GATEWAY)
    private readonly accountStatementGateway: SiesaAccountStatementGatewayPort,
    private readonly siesaSyncHealth: SiesaSyncHealthService,
  ) {}

  async check(
    organizationId: string,
    documentNumber: string,
    options?: CarteraCheckOptions,
  ): Promise<CarteraCheckResult> {
    const normalized = normalizeDocumentNumber(documentNumber);
    const key = `${organizationId}:${normalized}`;

    if (!options?.fresh) {
      const cached = this.cache.get(key);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.promise;
      }
    }

    const promise = this.checkUncached(organizationId, normalized);
    this.cache.set(key, {
      expiresAt: Date.now() + CARTERA_CACHE_TTL_MS,
      promise,
    });

    const result = await promise;
    if (result.checkFailed) {
      // Don't cache failed checks: let the next call retry against Siesa.
      this.cache.delete(key);
    }
    return result;
  }

  private async checkUncached(
    organizationId: string,
    normalizedDocumentNumber: string,
  ): Promise<CarteraCheckResult> {
    const client = await this.clientRepository.findByDocumentNumber(
      organizationId,
      normalizedDocumentNumber,
    );
    // Sin Siesa no hay cartera externa: se responde con lo que hay en la base, sin mora ni fallo.
    if (!(await this.siesaSyncHealth.isEnabled(organizationId))) {
      return {
        found: client !== null,
        hasOverdue: false,
        clientId: client?.id ?? null,
        checkFailed: false,
      };
    }
    if (!client) {
      const health = await this.siesaSyncHealth.getHealth(organizationId);
      return {
        found: false,
        hasOverdue: false,
        clientId: null,
        checkFailed: !health.isHealthy,
      };
    }
    try {
      const rows = await this.accountStatementGateway.pullAccountStatement(
        client.code,
      );
      return {
        found: true,
        hasOverdue: hasOverdueBalance(rows),
        clientId: client.id,
        checkFailed: false,
      };
    } catch {
      return {
        found: true,
        hasOverdue: false,
        clientId: client.id,
        checkFailed: true,
      };
    }
  }
}
