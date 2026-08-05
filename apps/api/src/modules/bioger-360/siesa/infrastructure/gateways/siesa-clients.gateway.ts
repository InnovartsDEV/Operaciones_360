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

  pullClients(): Promise<SiesaClientPayload[]> {
    return this.httpClient.request<SiesaClientPayload>({
      method: 'GET',
      url: '',
      params: {
        idCompania: this.siesaConfig.idCompania,
        descripcion: this.siesaConfig.clientsQueryDescription,
      },
    });
  }
}
