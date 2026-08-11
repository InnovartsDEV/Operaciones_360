import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SiesaIntegrationException } from '../../domain/errors/siesa-integration.exception';

// Env vars are read lazily (per-call getters), not validated at module init,
// so the rest of the app boots fine even before Siesa is configured — only
// calling a Siesa endpoint fails, with a clear "not configured" error.
@Injectable()
export class SiesaConfigService {
  constructor(private readonly config: ConfigService) {}

  private get(name: string): string | undefined {
    const value = this.config.get<string>(name);
    return value ? value : undefined;
  }

  private requireConfigured(name: string): string {
    const value = this.get(name);
    if (!value) {
      throw new SiesaIntegrationException(
        `Integración con Siesa no configurada: falta la variable de entorno ${name} en apps/api/.env.`,
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return value;
  }

  get baseUrl(): string {
    return this.requireConfigured('SIESA_BASE_URL');
  }

  get timeoutMs(): number {
    return Number(this.get('SIESA_TIMEOUT_MS') ?? 60000);
  }

  get idCompania(): string {
    return this.requireConfigured('SIESA_ID_COMPANIA');
  }

  get conniKey(): string {
    return this.requireConfigured('SIESA_CONNI_KEY');
  }

  get conniToken(): string {
    return this.requireConfigured('SIESA_CONNI_TOKEN');
  }

  get clientsQueryDescription(): string {
    return this.get('SIESA_CLIENTS_QUERY_DESCRIPTION') ?? 'TerceroCliente';
  }

  get clientNitField(): string | undefined {
    return this.get('SIESA_CLIENT_FIELD_NIT');
  }

  get clientCreditStatusField(): string | undefined {
    return this.get('SIESA_CLIENT_FIELD_CREDIT_STATUS');
  }

  get clientDaysDelinquentField(): string | undefined {
    return this.get('SIESA_CLIENT_FIELD_DAYS_DELINQUENT');
  }
}
