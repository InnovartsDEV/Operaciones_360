import { Module } from '@nestjs/common';
import { ParametersModule } from '../../core/parameters/parameters.module';
import { TreatmentsController } from './infrastructure/http/treatments.controller';
import { PrismaTreatmentRepository } from './infrastructure/persistence/prisma-treatment.repository';
import { TreatmentsService } from './application/treatments.service';
import { TREATMENT_REPOSITORY } from './domain/ports/treatment.repository.port';

@Module({
  imports: [ParametersModule],
  controllers: [TreatmentsController],
  providers: [
    TreatmentsService,
    { provide: TREATMENT_REPOSITORY, useClass: PrismaTreatmentRepository },
  ],
  exports: [TreatmentsService],
})
export class TreatmentsModule {}
