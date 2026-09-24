import { Module } from '@nestjs/common';
import { FixedRoutesModule } from '../fixed-routes/fixed-routes.module';
import { DriverPortalController } from './infrastructure/http/driver-portal.controller';
import { DriverPortalService } from './application/driver-portal.service';

@Module({
  imports: [FixedRoutesModule],
  controllers: [DriverPortalController],
  providers: [DriverPortalService],
})
export class DriverPortalModule {}
