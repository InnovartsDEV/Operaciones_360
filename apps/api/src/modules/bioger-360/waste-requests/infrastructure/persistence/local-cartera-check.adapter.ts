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
  CarteraCheckPort,
  CarteraCheckResult,
} from '../../domain/ports/cartera-check.port';

@Injectable()
export class LocalCarteraCheckAdapter implements CarteraCheckPort {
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
  ): Promise<CarteraCheckResult> {
    const normalized = normalizeDocumentNumber(documentNumber);
    const client = await this.clientRepository.findByDocumentNumber(
      organizationId,
      normalized,
    );
    if (!client) {
      const health = await this.siesaSyncHealth.getHealth();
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
