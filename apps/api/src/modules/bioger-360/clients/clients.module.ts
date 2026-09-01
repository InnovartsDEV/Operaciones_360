import { Module } from '@nestjs/common';
import { MembersModule } from '../../members/members.module';
import { ClientPortalProvisioningModule } from '../client-portal/client-portal-provisioning.module';
import { ClientsController } from './infrastructure/http/clients.controller';
import { PrismaClientRepository } from './infrastructure/persistence/prisma-client.repository';
import { ClientsService } from './application/clients.service';
import { CLIENT_REPOSITORY } from './domain/ports/client.repository.port';

@Module({
  imports: [MembersModule, ClientPortalProvisioningModule],
  controllers: [ClientsController],
  providers: [
    ClientsService,
    { provide: CLIENT_REPOSITORY, useClass: PrismaClientRepository },
  ],
  exports: [CLIENT_REPOSITORY, ClientsService],
})
export class ClientsModule {}
