import { Module } from '@nestjs/common';
import { TransportationCompaniesController } from './infrastructure/http/transportation-companies.controller';
import { PrismaTransportationCompanyRepository } from './infrastructure/persistence/prisma-transportation-company.repository';
import { TransportationCompaniesService } from './application/transportation-companies.service';
import { TRANSPORTATION_COMPANY_REPOSITORY } from './domain/ports/transportation-company.repository.port';

@Module({
  controllers: [TransportationCompaniesController],
  providers: [
    TransportationCompaniesService,
    {
      provide: TRANSPORTATION_COMPANY_REPOSITORY,
      useClass: PrismaTransportationCompanyRepository,
    },
  ],
  exports: [TRANSPORTATION_COMPANY_REPOSITORY, TransportationCompaniesService],
})
export class TransportationCompaniesModule {}
