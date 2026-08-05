import { HttpStatus, Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { mapSiesaError } from '../../domain/errors/map-siesa-error';
import { SiesaIntegrationException } from '../../domain/errors/siesa-integration.exception';
import {
  SIESA_AUTH_STRATEGY,
  type SiesaAuthStrategyPort,
} from '../../domain/ports/siesa-auth-strategy.port';
import type {
  SiesaHttpClientPort,
  SiesaRequestConfig,
} from '../../domain/ports/siesa-http-client.port';
import type { SiesaQueryResponse } from '../../domain/entities/siesa-client.entity';
import { SiesaConfigService } from './siesa-config.service';

@Injectable()
export class SiesaHttpClientAdapter
  implements SiesaHttpClientPort, OnModuleInit
{
  constructor(
    private readonly httpService: HttpService,
    private readonly siesaConfig: SiesaConfigService,
    @Inject(SIESA_AUTH_STRATEGY)
    private readonly authStrategy: SiesaAuthStrategyPort,
  ) {}

  onModuleInit() {
    // The only seam that changes if Siesa's auth mechanism changes (e.g. to
    // OAuth2 with token refresh): swap the injected authStrategy, this
    // interceptor stays the same.
    this.httpService.axiosRef.interceptors.request.use(async (config) => {
      const headers = await this.authStrategy.getAuthHeaders();
      for (const [name, value] of Object.entries(headers)) {
        config.headers.set(name, value);
      }
      return config;
    });
  }

  async request<T>(config: SiesaRequestConfig): Promise<T[]> {
    const url = `${this.siesaConfig.baseUrl}${config.url}`;
    try {
      const response = await this.httpService.axiosRef.request<
        SiesaQueryResponse<T>
      >({
        method: config.method,
        url,
        params: config.params,
        data: config.data,
        timeout: this.siesaConfig.timeoutMs,
      });
      const body = response.data;
      if (body.codigo !== 0) {
        throw new SiesaIntegrationException(
          body.mensaje || 'Siesa reportó un error en la consulta',
          HttpStatus.BAD_GATEWAY,
          body,
        );
      }
      return body.detalle?.Table ?? [];
    } catch (error) {
      throw mapSiesaError(error);
    }
  }
}
