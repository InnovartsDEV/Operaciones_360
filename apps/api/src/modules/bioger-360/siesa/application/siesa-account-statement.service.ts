import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../../tms/clients/domain/ports/client.repository.port';
import { hasOverdueBalance } from '../domain/account-statement-cartera';
import type { SiesaAccountStatementRow } from '../domain/entities/siesa-account-statement.entity';
import {
  SIESA_ACCOUNT_STATEMENT_GATEWAY,
  type SiesaAccountStatementGatewayPort,
} from '../domain/ports/siesa-account-statement-gateway.port';
import { SiesaSyncHealthService } from './siesa-sync-health.service';

@Injectable()
export class SiesaAccountStatementService {
  constructor(
    @Inject(SIESA_ACCOUNT_STATEMENT_GATEWAY)
    private readonly accountStatementGateway: SiesaAccountStatementGatewayPort,
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
    private readonly siesaIntegration: SiesaSyncHealthService,
  ) {}

  async forClient(
    organizationId: string,
    clientId: string,
  ): Promise<SiesaAccountStatementRow[]> {
    const client = await this.clientRepository.findById(clientId);
    if (!client || client.organizationId !== organizationId) {
      throw new NotFoundException('Cliente no encontrado.');
    }
    await this.siesaIntegration.assertEnabled(organizationId);
    return this.accountStatementGateway.pullAccountStatement(
      organizationId,
      client.code,
    );
  }
  async carteraStatusForClient(
    organizationId: string,
    clientId: string,
  ): Promise<{ hasOverdue: boolean; checkFailed: boolean }> {
    const client = await this.clientRepository.findById(clientId);
    if (!client || client.organizationId !== organizationId) {
      throw new NotFoundException('Cliente no encontrado.');
    }
    // Sin Siesa no hay cartera externa que consultar: el cliente no aparece en mora.
    if (!(await this.siesaIntegration.isEnabled(organizationId))) {
      return { hasOverdue: false, checkFailed: false };
    }
    try {
      const rows = await this.accountStatementGateway.pullAccountStatement(
        organizationId,
        client.code,
      );
      return { hasOverdue: hasOverdueBalance(rows), checkFailed: false };
    } catch {
      return { hasOverdue: false, checkFailed: true };
    }
  }
}
