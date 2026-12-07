import { Inject, Injectable } from '@nestjs/common';
import type { SiesaAccountStatementRow } from '../../domain/entities/siesa-account-statement.entity';
import type { SiesaAccountStatementGatewayPort } from '../../domain/ports/siesa-account-statement-gateway.port';
import {
  SIESA_HTTP_CLIENT,
  type SiesaHttpClientPort,
} from '../../domain/ports/siesa-http-client.port';
import { SiesaConfigService } from '../http/siesa-config.service';

@Injectable()
export class SiesaAccountStatementGateway implements SiesaAccountStatementGatewayPort {
  constructor(
    @Inject(SIESA_HTTP_CLIENT)
    private readonly httpClient: SiesaHttpClientPort,
    private readonly siesaConfig: SiesaConfigService,
  ) {}

  async pullAccountStatement(
    organizationId: string,
    idUsuario: string,
  ): Promise<SiesaAccountStatementRow[]> {
    const connection = await this.siesaConfig.forOrganization(organizationId);
    return this.httpClient.request<SiesaAccountStatementRow>({
      connection,
      method: 'GET',
      url: '',
      params: {
        idCompania: connection.idCompania,
        descripcion: connection.accountStatementQueryDescription,
        parametros: `idusuario='${idUsuario}'`,
      },
    });
  }
}
