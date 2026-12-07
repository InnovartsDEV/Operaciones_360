import { Inject, Injectable } from '@nestjs/common';
import type { SiesaClientPayload } from '../../domain/entities/siesa-client.entity';
import type { SiesaClientsGatewayPort } from '../../domain/ports/siesa-clients-gateway.port';
import {
  SIESA_HTTP_CLIENT,
  type SiesaHttpClientPort,
} from '../../domain/ports/siesa-http-client.port';
import { SiesaConfigService } from '../http/siesa-config.service';

@Injectable()
export class SiesaClientsGateway implements SiesaClientsGatewayPort {
  constructor(
    @Inject(SIESA_HTTP_CLIENT)
    private readonly httpClient: SiesaHttpClientPort,
    private readonly siesaConfig: SiesaConfigService,
  ) {}

  async pullClients(organizationId: string): Promise<SiesaClientPayload[]> {
    const connection = await this.siesaConfig.forOrganization(organizationId);
    return this.httpClient.request<SiesaClientPayload>({
      connection,
      method: 'GET',
      url: '',
      params: {
        idCompania: connection.idCompania,
        descripcion: connection.clientsQueryDescription,
      },
    });
  }
}
