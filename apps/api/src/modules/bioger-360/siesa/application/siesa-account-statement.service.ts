import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  CLIENT_REPOSITORY,
  type ClientRepositoryPort,
} from '../../clients/domain/ports/client.repository.port';
import { hasOverdueBalance } from '../domain/account-statement-cartera';
import type { SiesaAccountStatementRow } from '../domain/entities/siesa-account-statement.entity';
import {
  SIESA_ACCOUNT_STATEMENT_GATEWAY,
  type SiesaAccountStatementGatewayPort,
} from '../domain/ports/siesa-account-statement-gateway.port';

@Injectable()
export class SiesaAccountStatementService {
  constructor(
    @Inject(SIESA_ACCOUNT_STATEMENT_GATEWAY)
    private readonly accountStatementGateway: SiesaAccountStatementGatewayPort,
    @Inject(CLIENT_REPOSITORY)
    private readonly clientRepository: ClientRepositoryPort,
  ) {}

  async forClient(
    organizationId: string,
    clientId: string,
  ): Promise<SiesaAccountStatementRow[]> {
    const client = await this.clientRepository.findById(clientId);
    if (!client || client.organizationId !== organizationId) {
      throw new NotFoundException('Cliente no encontrado.');
    }
    return this.accountStatementGateway.pullAccountStatement(client.code);
  }
  async carteraStatusForClient(
    organizationId: string,
    clientId: string,
  ): Promise<{ hasOverdue: boolean; checkFailed: boolean }> {
    const client = await this.clientRepository.findById(clientId);
    if (!client || client.organizationId !== organizationId) {
      throw new NotFoundException('Cliente no encontrado.');
    }
    try {
      const rows = await this.accountStatementGateway.pullAccountStatement(
        client.code,
      );
      return { hasOverdue: hasOverdueBalance(rows), checkFailed: false };
    } catch {
      return { hasOverdue: false, checkFailed: true };
    }
  }
}
