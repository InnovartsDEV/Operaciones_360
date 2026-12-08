import { Module } from '@nestjs/common';
import { AuditModule } from '../../core/audit/audit.module';
import { PrismaModule } from '../../platform/prisma/prisma.module';
import { RouteSchedulingModule } from '../../tms/route-scheduling.module';
import { WasteRequestsModule } from '../../bioger-360/waste-requests/waste-requests.module';
import { DeliveryProposalsService } from './application/delivery-proposals.service';
import { DeliveryProposalsCoreModule } from './delivery-proposals-core.module';
import { DeliveryProposalsController } from './infrastructure/http/delivery-proposals.controller';

@Module({
  imports: [
    PrismaModule,
    AuditModule,
    RouteSchedulingModule,
    WasteRequestsModule,
    DeliveryProposalsCoreModule,
  ],
  controllers: [DeliveryProposalsController],
  providers: [DeliveryProposalsService],
  exports: [DeliveryProposalsService],
})
export class DeliveryProposalsModule {}
