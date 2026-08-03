import { Module } from '@nestjs/common';
import { RolesController } from './infrastructure/http/roles.controller';
import { PrismaRoleRepository } from './infrastructure/persistence/prisma-role.repository';
import { RolesService } from './application/roles.service';
import { ROLE_REPOSITORY } from './domain/ports/role.repository.port';

@Module({
  controllers: [RolesController],
  providers: [
    RolesService,
    { provide: ROLE_REPOSITORY, useClass: PrismaRoleRepository },
  ],
  exports: [RolesService],
})
export class RolesModule {}
