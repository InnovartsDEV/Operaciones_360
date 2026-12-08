import { Module } from '@nestjs/common';
import { MembersModule } from '../../core/members/members.module';
import { ClientPortalProvisioningModule } from '../../bioger-360/client-portal/client-portal-provisioning.module';
import { RouteSchedulingModule } from '../route-scheduling.module';
import { CarteraCacheModule } from '../../bioger-360/siesa/cartera-cache.module';
import { ClientFleetController } from './infrastructure/http/client-fleet.controller';
import { ClientGeneratorsController } from './infrastructure/http/client-generators.controller';
import { ClientsController } from './infrastructure/http/clients.controller';
import { PrismaClientRepository } from './infrastructure/persistence/prisma-client.repository';
import { ClientsService } from './application/clients.service';
import { CLIENT_REPOSITORY } from './domain/ports/client.repository.port';

@Module({
  imports: [
    MembersModule,
    ClientPortalProvisioningModule,
    CarteraCacheModule,
    RouteSchedulingModule,
  ],
  controllers: [
    ClientsController,
    ClientFleetController,
    ClientGeneratorsController,
  ],
  providers: [
    ClientsService,
    { provide: CLIENT_REPOSITORY, useClass: PrismaClientRepository },
  ],
  exports: [CLIENT_REPOSITORY, ClientsService],
})
export class ClientsModule {}
