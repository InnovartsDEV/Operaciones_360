import { forwardRef, Global, Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { TreatmentsModule } from '../treatments/treatments.module';
import { MailModule } from '../../platform/mail/mail.module';
import { WasteRequestsModule } from '../waste-requests/waste-requests.module';
import { SERVICE_COMPLETION_PORT } from '../../route-scheduling/domain/ports/service-completion.port';
import { WasteRequestCompletionAdapter } from './adapters/waste-request-completion.adapter';
import { EXCLUSIVE_DEMAND_PORT } from '../../route-scheduling/domain/ports/exclusive-demand.port';
import { CLIENT_DIRECTORY_PORT } from '../../route-scheduling/domain/ports/client-directory.port';
import { VEHICLE_CAPACITY_PORT } from '../../route-scheduling/domain/ports/vehicle-capacity.port';
import { SCHEDULING_NOTIFICATION_PORT } from '../../route-scheduling/domain/ports/scheduling-notification.port';
import { RECURRING_DEMAND_PORT } from '../../route-scheduling/domain/ports/recurring-demand.port';
import { CLIENT_FINAL_DESTINATION_PORT } from '../../route-scheduling/domain/ports/client-final-destination.port';
import { SERVICE_LOCATION_PORT } from '../../route-scheduling/domain/ports/service-location.port';
import { WASTE_TREATMENT_CATALOG_PORT } from '../../route-scheduling/domain/ports/waste-treatment-catalog.port';
import { SERVICE_WASTE_DETAIL_PORT } from '../../route-scheduling/domain/ports/service-waste-detail.port';
import { SCHEDULED_SERVICE_CHANGE_PORT } from '../../route-scheduling/domain/ports/scheduled-service-change.port';
import { CLIENT_WASTE_TYPES_PORT } from '../../route-scheduling/domain/ports/client-waste-types.port';
import { COLLECTION_NOTIFICATION_PORT } from '../../route-scheduling/domain/ports/collection-notification.port';
import { ClientWasteTypesAdapter } from './adapters/client-waste-types.adapter';
import { WasteRequestScheduleSyncAdapter } from './adapters/waste-request-schedule-sync.adapter';
import { WasteRequestWasteDetailAdapter } from './adapters/waste-request-waste-detail.adapter';
import { WasteRequestDemandAdapter } from './adapters/waste-request-demand.adapter';
import { ClientDirectoryAdapter } from './adapters/client-directory.adapter';
import { AxleConfigurationCapacityAdapter } from './adapters/axle-configuration-capacity.adapter';
import { MailSchedulingNotificationAdapter } from './adapters/mail-scheduling-notification.adapter';
import { WasteRequestRecurringDemandAdapter } from './adapters/waste-request-recurring-demand.adapter';
import { WasteRequestClientFinalDestinationAdapter } from './adapters/waste-request-client-final-destination.adapter';
import { WasteRequestServiceLocationAdapter } from './adapters/waste-request-service-location.adapter';
import { TreatmentCatalogAdapter } from './adapters/treatment-catalog.adapter';
import { PortalCollectionNotificationAdapter } from './adapters/portal-collection-notification.adapter';
import { CLIENT_CONTRACT_COVERAGE_PORT } from '../../route-scheduling/domain/ports/client-contract-coverage.port';
import { ClientContractCoverageAdapter } from './adapters/client-contract-coverage.adapter';
import { DELIVERY_WINDOW_PROGRESS_PORT } from '../../route-scheduling/domain/ports/delivery-window-progress.port';
import { WasteRequestDeliveryWindowProgressAdapter } from './adapters/waste-request-delivery-window-progress.adapter';

@Global()
@Module({
  imports: [
    ClientsModule,
    TreatmentsModule,
    MailModule,
    forwardRef(() => WasteRequestsModule),
  ],
  providers: [
    { provide: EXCLUSIVE_DEMAND_PORT, useClass: WasteRequestDemandAdapter },
    { provide: CLIENT_DIRECTORY_PORT, useClass: ClientDirectoryAdapter },
    { provide: CLIENT_WASTE_TYPES_PORT, useClass: ClientWasteTypesAdapter },
    {
      provide: VEHICLE_CAPACITY_PORT,
      useClass: AxleConfigurationCapacityAdapter,
    },
    {
      provide: SCHEDULING_NOTIFICATION_PORT,
      useClass: MailSchedulingNotificationAdapter,
    },
    {
      provide: RECURRING_DEMAND_PORT,
      useClass: WasteRequestRecurringDemandAdapter,
    },
    {
      provide: CLIENT_FINAL_DESTINATION_PORT,
      useClass: WasteRequestClientFinalDestinationAdapter,
    },
    {
      provide: SERVICE_LOCATION_PORT,
      useClass: WasteRequestServiceLocationAdapter,
    },
    {
      provide: WASTE_TREATMENT_CATALOG_PORT,
      useClass: TreatmentCatalogAdapter,
    },
    {
      provide: SERVICE_WASTE_DETAIL_PORT,
      useClass: WasteRequestWasteDetailAdapter,
    },
    {
      provide: SCHEDULED_SERVICE_CHANGE_PORT,
      useClass: WasteRequestScheduleSyncAdapter,
    },
    {
      provide: COLLECTION_NOTIFICATION_PORT,
      useClass: PortalCollectionNotificationAdapter,
    },
    {
      provide: SERVICE_COMPLETION_PORT,
      useClass: WasteRequestCompletionAdapter,
    },
    {
      provide: CLIENT_CONTRACT_COVERAGE_PORT,
      useClass: ClientContractCoverageAdapter,
    },
    {
      provide: DELIVERY_WINDOW_PROGRESS_PORT,
      useClass: WasteRequestDeliveryWindowProgressAdapter,
    },
  ],
  exports: [
    EXCLUSIVE_DEMAND_PORT,
    CLIENT_DIRECTORY_PORT,
    CLIENT_WASTE_TYPES_PORT,
    VEHICLE_CAPACITY_PORT,
    SCHEDULING_NOTIFICATION_PORT,
    RECURRING_DEMAND_PORT,
    CLIENT_FINAL_DESTINATION_PORT,
    SERVICE_LOCATION_PORT,
    WASTE_TREATMENT_CATALOG_PORT,
    SERVICE_WASTE_DETAIL_PORT,
    SCHEDULED_SERVICE_CHANGE_PORT,
    COLLECTION_NOTIFICATION_PORT,
    SERVICE_COMPLETION_PORT,
    CLIENT_CONTRACT_COVERAGE_PORT,
    DELIVERY_WINDOW_PROGRESS_PORT,
  ],
})
export class SchedulingIntegrationModule {}
