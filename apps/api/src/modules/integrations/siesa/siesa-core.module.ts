import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import * as http from 'node:http';
import * as https from 'node:https';
import { SiesaConfigService } from './infrastructure/http/siesa-config.service';
import { SiesaHttpClientAdapter } from './infrastructure/http/siesa-http-client.adapter';
import { SiesaConniTokenStrategy } from './infrastructure/auth/siesa-conni-token.strategy';
import { SiesaClientsGateway } from './infrastructure/gateways/siesa-clients.gateway';
import { SiesaAccountStatementGateway } from './infrastructure/gateways/siesa-account-statement.gateway';
import { SIESA_AUTH_STRATEGY } from './domain/ports/siesa-auth-strategy.port';
import { SIESA_HTTP_CLIENT } from './domain/ports/siesa-http-client.port';
import { SIESA_CLIENTS_GATEWAY } from './domain/ports/siesa-clients-gateway.port';
import { SIESA_ACCOUNT_STATEMENT_GATEWAY } from './domain/ports/siesa-account-statement-gateway.port';
import { SiesaSyncHealthService } from './application/siesa-sync-health.service';

/**
 * Infraestructura de Siesa sin dependencias de otros módulos de negocio.
 * Vive aparte para que los adaptadores puedan reutilizarse (por ejemplo, el
 * cache de cartera) sin arrastrar el ciclo clientes <-> siesa.
 */
@Module({
  imports: [
    HttpModule.register({
      timeout: 60000,
      httpAgent: new http.Agent({ keepAlive: true }),
      httpsAgent: new https.Agent({ keepAlive: true }),
    }),
  ],
  providers: [
    SiesaConfigService,
    SiesaSyncHealthService,
    { provide: SIESA_AUTH_STRATEGY, useClass: SiesaConniTokenStrategy },
    { provide: SIESA_HTTP_CLIENT, useClass: SiesaHttpClientAdapter },
    { provide: SIESA_CLIENTS_GATEWAY, useClass: SiesaClientsGateway },
    {
      provide: SIESA_ACCOUNT_STATEMENT_GATEWAY,
      useClass: SiesaAccountStatementGateway,
    },
  ],
  exports: [
    SiesaConfigService,
    SiesaSyncHealthService,
    SIESA_AUTH_STRATEGY,
    SIESA_HTTP_CLIENT,
    SIESA_CLIENTS_GATEWAY,
    SIESA_ACCOUNT_STATEMENT_GATEWAY,
  ],
})
export class SiesaCoreModule {}
