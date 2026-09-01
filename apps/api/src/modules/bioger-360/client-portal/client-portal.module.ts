import { Module } from '@nestjs/common';
import { WasteRequestsModule } from '../waste-requests/waste-requests.module';
import { ClientPortalController } from './infrastructure/http/client-portal.controller';
import { ClientPortalService } from './application/client-portal.service';

@Module({
  imports: [WasteRequestsModule],
  controllers: [ClientPortalController],
  providers: [ClientPortalService],
})
export class ClientPortalModule {}
