import { Module } from '@nestjs/common';
import { AreasController } from './infrastructure/http/areas.controller';
import { PrismaAreaRepository } from './infrastructure/persistence/prisma-area.repository';
import { AreasService } from './application/areas.service';
import { AREA_REPOSITORY } from './domain/ports/area.repository.port';

@Module({
  controllers: [AreasController],
  providers: [
    AreasService,
    { provide: AREA_REPOSITORY, useClass: PrismaAreaRepository },
  ],
  exports: [AREA_REPOSITORY, AreasService],
})
export class AreasModule {}
