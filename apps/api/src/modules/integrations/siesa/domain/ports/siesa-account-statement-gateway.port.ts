import type { SiesaAccountStatementRow } from '../entities/siesa-account-statement.entity';

export const SIESA_ACCOUNT_STATEMENT_GATEWAY = Symbol(
  'SIESA_ACCOUNT_STATEMENT_GATEWAY',
);

export interface SiesaAccountStatementGatewayPort {
  pullAccountStatement(
    organizationId: string,
    idUsuario: string,
  ): Promise<SiesaAccountStatementRow[]>;
}
