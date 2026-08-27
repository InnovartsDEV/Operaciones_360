import { Global, Module } from '@nestjs/common';
import { ClientsModule } from '../clients/clients.module';
import { MailModule } from '../../mail/mail.module';
import { EXCLUSIVE_DEMAND_PORT } from '../../route-scheduling/domain/ports/exclusive-demand.port';
import { CLIENT_DIRECTORY_PORT } from '../../route-scheduling/domain/ports/client-directory.port';
import { VEHICLE_CAPACITY_PORT } from '../../route-scheduling/domain/ports/vehicle-capacity.port';
import { SCHEDULING_NOTIFICATION_PORT } from '../../route-scheduling/domain/ports/scheduling-notification.port';
import { RECURRING_DEMAND_PORT } from '../../route-scheduling/domain/ports/recurring-demand.port';
import { CLIENT_FINAL_DESTINATION_PORT } from '../../route-scheduling/domain/ports/client-final-destination.port';
import { SERVICE_LOCATION_PORT } from '../../route-scheduling/domain/ports/service-location.port';
import { WasteRequestDemandAdapter } from './adapters/waste-request-demand.adapter';
import { ClientDirectoryAdapter } from './adapters/client-directory.adapter';
import { ParameterVehicleCapacityAdapter } from './adapters/parameter-vehicle-capacity.adapter';
import { MailSchedulingNotificationAdapter } from './adapters/mail-scheduling-notification.adapter';
import { WasteRequestRecurringDemandAdapter } from './adapters/waste-request-recurring-demand.adapter';
import { WasteRequestClientFinalDestinationAdapter } from './adapters/waste-request-client-final-destination.adapter';
import { WasteRequestServiceLocationAdapter } from './adapters/waste-request-service-location.adapter';

@Global()
@Module({
  imports: [ClientsModule, MailModule],
  providers: [
    { provide: EXCLUSIVE_DEMAND_PORT, useClass: WasteRequestDemandAdapter },
    { provide: CLIENT_DIRECTORY_PORT, useClass: ClientDirectoryAdapter },
    {
      provide: VEHICLE_CAPACITY_PORT,
      useClass: ParameterVehicleCapacityAdapter,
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
  ],
  exports: [
    EXCLUSIVE_DEMAND_PORT,
    CLIENT_DIRECTORY_PORT,
    VEHICLE_CAPACITY_PORT,
    SCHEDULING_NOTIFICATION_PORT,
    RECURRING_DEMAND_PORT,
    CLIENT_FINAL_DESTINATION_PORT,
    SERVICE_LOCATION_PORT,
  ],
})
export class SchedulingIntegrationModule {}
