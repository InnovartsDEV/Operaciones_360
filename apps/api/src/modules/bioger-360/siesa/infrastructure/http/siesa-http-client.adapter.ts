import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import {
  isSiesaNoRecordsFoundError,
  mapSiesaError,
} from '../../domain/errors/map-siesa-error';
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

@Injectable()
export class SiesaHttpClientAdapter implements SiesaHttpClientPort {
  constructor(
    private readonly httpService: HttpService,
    @Inject(SIESA_AUTH_STRATEGY)
    private readonly authStrategy: SiesaAuthStrategyPort,
  ) {}

  async request<T>(config: SiesaRequestConfig): Promise<T[]> {
    const url = `${config.connection.baseUrl}${config.url}`;
    const headers = await this.authStrategy.getAuthHeaders(config.connection);
    try {
      const response = await this.httpService.axiosRef.request<
        SiesaQueryResponse<T>
      >({
        method: config.method,
        url,
        params: config.params,
        data: config.data,
        headers,
        timeout: config.connection.timeoutMs,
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
      if (isSiesaNoRecordsFoundError(error)) return [];
      throw mapSiesaError(error);
    }
  }
}
