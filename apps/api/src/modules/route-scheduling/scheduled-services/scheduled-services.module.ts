import { Module } from '@nestjs/common';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { FixedRoutesModule } from '../fixed-routes/fixed-routes.module';
import { AvailabilityModule } from '../availability/availability.module';
import { FleetsModule } from '../fleets/fleets.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WeighingSettingsModule } from '../weighing-settings/weighing-settings.module';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import { ClientServicesService } from './application/client-services.service';
import { CollectionEvidenceService } from './application/collection-evidence.service';
import { ScheduledServicesService } from './application/scheduled-services.service';
import { UpcomingServiceAlertsService } from './application/upcoming-service-alerts.service';
import { ScheduledServicesController } from './infrastructure/http/scheduled-services.controller';

@Module({
  imports: [
    VehiclesModule,
    FixedRoutesModule,
    AvailabilityModule,
    FleetsModule,
    NotificationsModule,
    WeighingSettingsModule,
    FileStorageModule,
  ],
  controllers: [ScheduledServicesController],
  providers: [
    ScheduledServicesService,
    UpcomingServiceAlertsService,
    CollectionEvidenceService,
    ClientServicesService,
  ],
  exports: [
    ScheduledServicesService,
    CollectionEvidenceService,
    ClientServicesService,
  ],
})
export class ScheduledServicesModule {}
