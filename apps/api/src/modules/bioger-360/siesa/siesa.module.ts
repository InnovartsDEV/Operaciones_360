import { forwardRef, Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import * as http from 'node:http';
import * as https from 'node:https';
import { ClientsModule } from '../clients/clients.module';
import { WasteRequestsModule } from '../waste-requests/waste-requests.module';
import { SiesaController } from './infrastructure/http/siesa.controller';
import { SiesaConfigService } from './infrastructure/http/siesa-config.service';
import { SiesaHttpClientAdapter } from './infrastructure/http/siesa-http-client.adapter';
import { SiesaConniTokenStrategy } from './infrastructure/auth/siesa-conni-token.strategy';
import { SiesaClientsGateway } from './infrastructure/gateways/siesa-clients.gateway';
import { SiesaAccountStatementGateway } from './infrastructure/gateways/siesa-account-statement.gateway';
import { SiesaClientsSyncService } from './application/siesa-clients-sync.service';
import { SiesaSyncHealthService } from './application/siesa-sync-health.service';
import { SiesaAccountStatementService } from './application/siesa-account-statement.service';
import { SIESA_AUTH_STRATEGY } from './domain/ports/siesa-auth-strategy.port';
import { SIESA_HTTP_CLIENT } from './domain/ports/siesa-http-client.port';
import { SIESA_CLIENTS_GATEWAY } from './domain/ports/siesa-clients-gateway.port';
import { SIESA_ACCOUNT_STATEMENT_GATEWAY } from './domain/ports/siesa-account-statement-gateway.port';

@Module({
  imports: [
    HttpModule.register({
      timeout: 60000,
      httpAgent: new http.Agent({ keepAlive: true }),
      httpsAgent: new https.Agent({ keepAlive: true }),
    }),
    ClientsModule,
    forwardRef(() => WasteRequestsModule),
  ],
  controllers: [SiesaController],
  providers: [
    SiesaConfigService,
    { provide: SIESA_AUTH_STRATEGY, useClass: SiesaConniTokenStrategy },
    { provide: SIESA_HTTP_CLIENT, useClass: SiesaHttpClientAdapter },
    { provide: SIESA_CLIENTS_GATEWAY, useClass: SiesaClientsGateway },
    {
      provide: SIESA_ACCOUNT_STATEMENT_GATEWAY,
      useClass: SiesaAccountStatementGateway,
    },
    SiesaClientsSyncService,
    SiesaSyncHealthService,
    SiesaAccountStatementService,
  ],
  exports: [
    SIESA_HTTP_CLIENT,
    SIESA_CLIENTS_GATEWAY,
    SIESA_ACCOUNT_STATEMENT_GATEWAY,
    SiesaClientsSyncService,
    SiesaSyncHealthService,
  ],
})
export class SiesaModule {}
