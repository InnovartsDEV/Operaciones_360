import { Module } from '@nestjs/common';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { DisposalSitesModule } from '../../parameters/disposal-sites/disposal-sites.module';
import { ZonesModule } from '../../parameters/zones/zones.module';
import { DriversModule } from '../fleets/drivers/drivers.module';
import { VehicleAssignmentsModule } from '../fleets/vehicle-assignments/vehicle-assignments.module';
import { AuditModule } from '../../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { FixedRoutesController } from './infrastructure/http/fixed-routes.controller';
import { RouteScheduleController } from './infrastructure/http/route-schedule.controller';
import { PrismaFixedRouteRepository } from './infrastructure/persistence/prisma-fixed-route.repository';
import { PrismaScheduledServiceRepository } from './infrastructure/persistence/prisma-scheduled-service.repository';
import { PrismaScheduledServiceResultRepository } from './infrastructure/persistence/prisma-scheduled-service-result.repository';
import { PrismaRouteExclusionRepository } from './infrastructure/persistence/prisma-route-exclusion.repository';
import { FixedRoutesService } from './application/fixed-routes.service';
import { RouteScheduleService } from './application/route-schedule.service';
import { ClientRecurringDeliveriesService } from './application/client-recurring-deliveries.service';
import { PlannedRouteService } from './application/planned-route.service';
import { ScheduleServicesService } from './application/schedule-services.service';
import { ServiceAddressResolver } from './application/service-address.resolver';
import { ScheduledServiceNumberService } from './application/scheduled-service-number.service';
import { FIXED_ROUTE_REPOSITORY } from './domain/ports/fixed-route.repository.port';
import { SCHEDULED_SERVICE_REPOSITORY } from './domain/ports/scheduled-service.repository.port';
import { SCHEDULED_SERVICE_RESULT_REPOSITORY } from './domain/ports/scheduled-service-result.repository.port';
import { ROUTE_EXCLUSION_REPOSITORY } from './domain/ports/route-exclusion.repository.port';

@Module({
  imports: [
    VehiclesModule,
    DisposalSitesModule,
    ZonesModule,
    DriversModule,
    VehicleAssignmentsModule,
    AuditModule,
    NotificationsModule,
  ],
  controllers: [FixedRoutesController, RouteScheduleController],
  providers: [
    FixedRoutesService,
    RouteScheduleService,
    PlannedRouteService,
    ClientRecurringDeliveriesService,
    ScheduleServicesService,
    ServiceAddressResolver,
    ScheduledServiceNumberService,
    { provide: FIXED_ROUTE_REPOSITORY, useClass: PrismaFixedRouteRepository },
    {
      provide: SCHEDULED_SERVICE_REPOSITORY,
      useClass: PrismaScheduledServiceRepository,
    },
    {
      provide: SCHEDULED_SERVICE_RESULT_REPOSITORY,
      useClass: PrismaScheduledServiceResultRepository,
    },
    {
      provide: ROUTE_EXCLUSION_REPOSITORY,
      useClass: PrismaRouteExclusionRepository,
    },
  ],
  exports: [
    FIXED_ROUTE_REPOSITORY,
    SCHEDULED_SERVICE_REPOSITORY,
    SCHEDULED_SERVICE_RESULT_REPOSITORY,
    FixedRoutesService,
    RouteScheduleService,
    PlannedRouteService,
    ClientRecurringDeliveriesService,
    ServiceAddressResolver,
  ],
})
export class FixedRoutesModule {}
