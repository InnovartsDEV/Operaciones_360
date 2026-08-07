import { forwardRef, Module } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { WasteRequestsModule } from '../waste-requests/waste-requests.module';
import { CLIENT_PORTAL_PROVISIONING_PORT } from '../waste-requests/domain/ports/client-portal-provisioning.port';
import { ClientPortalController } from './infrastructure/http/client-portal.controller';
import { ClientPortalService } from './application/client-portal.service';
import { ClientPortalProvisioningService } from './application/client-portal-provisioning.service';

@Module({
  imports: [AuthModule, forwardRef(() => WasteRequestsModule)],
  controllers: [ClientPortalController],
  providers: [
    ClientPortalService,
    {
      provide: CLIENT_PORTAL_PROVISIONING_PORT,
      useClass: ClientPortalProvisioningService,
    },
  ],
  exports: [CLIENT_PORTAL_PROVISIONING_PORT],
})
export class ClientPortalModule {}
