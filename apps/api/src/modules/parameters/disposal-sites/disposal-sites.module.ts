import { Module } from '@nestjs/common';
import { ParametersModule } from '../parameters.module';
import { DisposalSitesController } from './infrastructure/http/disposal-sites.controller';
import { PrismaDisposalSiteRepository } from './infrastructure/persistence/prisma-disposal-site.repository';
import { DisposalSitesService } from './application/disposal-sites.service';
import { DISPOSAL_SITE_REPOSITORY } from './domain/ports/disposal-site.repository.port';

@Module({
  imports: [ParametersModule],
  controllers: [DisposalSitesController],
  providers: [
    DisposalSitesService,
    {
      provide: DISPOSAL_SITE_REPOSITORY,
      useClass: PrismaDisposalSiteRepository,
    },
  ],
  exports: [DISPOSAL_SITE_REPOSITORY, DisposalSitesService],
})
export class DisposalSitesModule {}
