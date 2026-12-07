import { Module } from '@nestjs/common';
import { RolesController } from './infrastructure/http/roles.controller';
import { PrismaRoleRepository } from './infrastructure/persistence/prisma-role.repository';
import { PrismaRoleOverrideRepository } from './infrastructure/persistence/prisma-role-override.repository';
import { RolesService } from './application/roles.service';
import { ROLE_REPOSITORY } from './domain/ports/role.repository.port';
import { ROLE_OVERRIDE_REPOSITORY } from './domain/ports/role-override.repository.port';

@Module({
  controllers: [RolesController],
  providers: [
    RolesService,
    { provide: ROLE_REPOSITORY, useClass: PrismaRoleRepository },
    {
      provide: ROLE_OVERRIDE_REPOSITORY,
      useClass: PrismaRoleOverrideRepository,
    },
  ],
  exports: [RolesService],
})
export class RolesModule {}
