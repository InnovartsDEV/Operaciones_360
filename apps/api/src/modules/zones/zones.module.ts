import { Module } from '@nestjs/common';
import { ZonesController } from './infrastructure/http/zones.controller';
import { PrismaZoneRepository } from './infrastructure/persistence/prisma-zone.repository';
import { ZonesService } from './application/zones.service';
import { ZONE_REPOSITORY } from './domain/ports/zone.repository.port';

@Module({
  controllers: [ZonesController],
  providers: [
    ZonesService,
    { provide: ZONE_REPOSITORY, useClass: PrismaZoneRepository },
  ],
  exports: [ZONE_REPOSITORY, ZonesService],
})
export class ZonesModule {}
