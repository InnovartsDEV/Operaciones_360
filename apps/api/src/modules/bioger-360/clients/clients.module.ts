import { Module } from '@nestjs/common';
import { ClientsController } from './infrastructure/http/clients.controller';
import { PrismaClientRepository } from './infrastructure/persistence/prisma-client.repository';
import { ClientsService } from './application/clients.service';
import { CLIENT_REPOSITORY } from './domain/ports/client.repository.port';

@Module({
  controllers: [ClientsController],
  providers: [
    ClientsService,
    { provide: CLIENT_REPOSITORY, useClass: PrismaClientRepository },
  ],
  exports: [CLIENT_REPOSITORY, ClientsService],
})
export class ClientsModule {}
