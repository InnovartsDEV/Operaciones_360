import { Module } from '@nestjs/common';
import { OrganizationsController } from './infrastructure/http/organizations.controller';
import { MyOrganizationsController } from './infrastructure/http/my-organizations.controller';
import { PrismaOrganizationRepository } from './infrastructure/persistence/prisma-organization.repository';
import { OrganizationsService } from './application/organizations.service';
import { ORGANIZATION_REPOSITORY } from './domain/ports/organization.repository.port';

@Module({
  controllers: [OrganizationsController, MyOrganizationsController],
  providers: [
    OrganizationsService,
    {
      provide: ORGANIZATION_REPOSITORY,
      useClass: PrismaOrganizationRepository,
    },
  ],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
