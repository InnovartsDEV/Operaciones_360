import { AxleConfigurationsModule } from '../../parameters/axle-configurations/axle-configurations.module';
import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import {
  FileStorageService,
  MAX_DOCUMENT_SIZE_BYTES,
} from '../../../common/storage/file-storage.service';
import { RouteSchedulingModule } from '../../route-scheduling/route-scheduling.module';
import { WasteRequestsModule } from '../waste-requests/waste-requests.module';
import { WasteTypesModule } from '../../parameters/waste-types/waste-types.module';
import { PrismaModule } from '../../platform/prisma/prisma.module';
import { ClientPortalRequestsController } from './infrastructure/http/client-portal-requests.controller';
import { ClientPortalRegistrationController } from './infrastructure/http/client-portal-registration.controller';
import { ClientPortalRequestsService } from './application/client-portal-requests.service';
import { ClientPortalRegistrationService } from './application/client-portal-registration.service';
import { ClientPortalController } from './infrastructure/http/client-portal.controller';
import { ClientPortalService } from './application/client-portal.service';
import { ClientPortalWeighingsController } from './infrastructure/http/client-portal-weighings.controller';
import { ClientPortalWeighingsService } from './application/client-portal-weighings.service';
import { ClientPortalNotificationsController } from './infrastructure/http/client-portal-notifications.controller';
import { ClientPortalNotificationsService } from './application/client-portal-notifications.service';
import { ClientPortalFleetController } from './infrastructure/http/client-portal-fleet.controller';
import { ClientPortalFleetService } from './application/client-portal-fleet.service';
import { ClientPortalDeliveriesController } from './infrastructure/http/client-portal-deliveries.controller';
import { ClientPortalDeliveriesService } from './application/client-portal-deliveries.service';
import { MailModule } from '../../platform/mail/mail.module';
import { DeliveryProposalsCoreModule } from '../delivery-proposals/delivery-proposals-core.module';
import { ClientPortalServicesController } from './infrastructure/http/client-portal-services.controller';
import { ClientPortalServicesService } from './application/client-portal-services.service';
import { ClientPortalGeneratorsController } from './infrastructure/http/client-portal-generators.controller';
import { ClientPortalGeneratorsService } from './application/client-portal-generators.service';
import { ClientPortalReportsController } from './infrastructure/http/client-portal-reports.controller';
import { ClientPortalReportsService } from './application/client-portal-reports.service';

@Module({
  imports: [
    WasteRequestsModule,
    WasteTypesModule,
    AxleConfigurationsModule,
    PrismaModule,
    MailModule,
    AuthModule,
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60000, limit: 20 }]),
    RouteSchedulingModule,
    DeliveryProposalsCoreModule,
    FileStorageModule,
    MulterModule.registerAsync({
      imports: [FileStorageModule],
      inject: [FileStorageService],
      useFactory: (fileStorage: FileStorageService) => ({
        storage: fileStorage.storage(),
        limits: { fileSize: MAX_DOCUMENT_SIZE_BYTES },
      }),
    }),
  ],
  controllers: [
    ClientPortalController,
    ClientPortalRequestsController,
    ClientPortalRegistrationController,
    ClientPortalWeighingsController,
    ClientPortalNotificationsController,
    ClientPortalServicesController,
    ClientPortalFleetController,
    ClientPortalDeliveriesController,
    ClientPortalGeneratorsController,
    ClientPortalReportsController,
  ],
  providers: [
    ClientPortalService,
    ClientPortalRequestsService,
    ClientPortalRegistrationService,
    ClientPortalWeighingsService,
    ClientPortalNotificationsService,
    ClientPortalServicesService,
    ClientPortalFleetService,
    ClientPortalDeliveriesService,
    ClientPortalGeneratorsService,
    ClientPortalReportsService,
  ],
})
export class ClientPortalModule {}
