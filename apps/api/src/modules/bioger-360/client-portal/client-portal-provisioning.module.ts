import { Module } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { MailModule } from '../../platform/mail/mail.module';
import { CLIENT_PORTAL_PROVISIONING_PORT } from '../waste-requests/domain/ports/client-portal-provisioning.port';
import { ClientPortalProvisioningService } from './application/client-portal-provisioning.service';

@Module({
  imports: [AuthModule, MailModule],
  providers: [
    {
      provide: CLIENT_PORTAL_PROVISIONING_PORT,
      useClass: ClientPortalProvisioningService,
    },
  ],
  exports: [CLIENT_PORTAL_PROVISIONING_PORT],
})
export class ClientPortalProvisioningModule {}
