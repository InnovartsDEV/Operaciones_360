import { Module } from '@nestjs/common';
import { DisposalSitesModule } from '../disposal-sites/disposal-sites.module';
import { ScalesController } from './infrastructure/http/scales.controller';
import { PrismaScaleRepository } from './infrastructure/persistence/prisma-scale.repository';
import { ScalesService } from './application/scales.service';
import { SCALE_REPOSITORY } from './domain/ports/scale.repository.port';

@Module({
  imports: [DisposalSitesModule],
  controllers: [ScalesController],
  providers: [
    ScalesService,
    { provide: SCALE_REPOSITORY, useClass: PrismaScaleRepository },
  ],
  exports: [SCALE_REPOSITORY, ScalesService],
})
export class ScalesModule {}
