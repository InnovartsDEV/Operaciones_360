import { Module } from '@nestjs/common';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { FixedRoutesModule } from '../fixed-routes/fixed-routes.module';
import { AvailabilityModule } from '../availability/availability.module';
import { FleetsModule } from '../fleets/fleets.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WeighingSettingsModule } from '../../yms/weighing-settings/weighing-settings.module';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import { ClientServicesService } from './application/client-services.service';
import { ClientDeliveriesService } from './application/client-deliveries.service';
import { DeliveryWindowsService } from './application/delivery-windows.service';
import { ScheduledServiceNumberService } from '../fixed-routes/application/scheduled-service-number.service';
import { CollectionEvidenceService } from './application/collection-evidence.service';
import { ScheduledServicesService } from './application/scheduled-services.service';
import { UpcomingServiceAlertsService } from './application/upcoming-service-alerts.service';
import { ScheduledServicesController } from './infrastructure/http/scheduled-services.controller';
import { ScheduleEvidenceController } from './infrastructure/http/schedule-evidence.controller';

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
  controllers: [ScheduledServicesController, ScheduleEvidenceController],
  providers: [
    ScheduledServicesService,
    UpcomingServiceAlertsService,
    CollectionEvidenceService,
    ClientServicesService,
    ClientDeliveriesService,
    DeliveryWindowsService,
    ScheduledServiceNumberService,
  ],
  exports: [
    ScheduledServicesService,
    CollectionEvidenceService,
    ClientServicesService,
    ClientDeliveriesService,
    DeliveryWindowsService,
  ],
})
export class ScheduledServicesModule {}
