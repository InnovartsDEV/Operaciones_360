import { Module } from '@nestjs/common';
import { WasteTypesController } from './infrastructure/http/waste-types.controller';
import { PrismaWasteTypeRepository } from './infrastructure/persistence/prisma-waste-type.repository';
import { WasteTypesService } from './application/waste-types.service';
import { WASTE_TYPE_REPOSITORY } from './domain/ports/waste-type.repository.port';

@Module({
  controllers: [WasteTypesController],
  providers: [
    WasteTypesService,
    {
      provide: WASTE_TYPE_REPOSITORY,
      useClass: PrismaWasteTypeRepository,
    },
  ],
  exports: [WASTE_TYPE_REPOSITORY, WasteTypesService],
})
export class WasteTypesModule {}
