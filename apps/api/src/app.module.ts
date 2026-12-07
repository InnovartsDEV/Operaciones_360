import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { PrismaModule } from './modules/prisma/prisma.module';
import { PrismaService } from './modules/prisma/prisma.service';
import { RedisModule } from './modules/redis/redis.module';
import { MailModule } from './modules/mail/mail.module';
import { MAIL_PORT } from './modules/mail/domain/ports/mail.port';
import type { MailPort } from './modules/mail/domain/ports/mail.port';
import { createAuth } from './lib/Auth';
import { validateEnv } from './config/env.validation';
import { MeController } from './modules/auth/auth.controller';
import { HealthController } from './modules/health/health.controller';
import { ParametersModule } from './modules/parameters/parameters.module';
import { MembersModule } from './modules/members/members.module';
import { AuditModule } from './modules/audit/audit.module';
import { AreasModule } from './modules/areas/areas.module';
import { RolesModule } from './modules/roles/roles.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { OrganizationBrandingModule } from './modules/organization-branding/organization-branding.module';
import { OrganizationModulesModule } from './modules/organization-modules/organization-modules.module';
import { UsersModule } from './modules/users/users.module';
import { ZonesModule } from './modules/parameters/zones/zones.module';
import { DisposalSitesModule } from './modules/parameters/disposal-sites/disposal-sites.module';
import { WasteTypesModule } from './modules/parameters/waste-types/waste-types.module';
import { AxleConfigurationsModule } from './modules/parameters/axle-configurations/axle-configurations.module';
import { ScalesModule } from './modules/parameters/scales/scales.module';
import { ClientsModule } from './modules/bioger-360/clients/clients.module';
import { SiesaModule } from './modules/bioger-360/siesa/siesa.module';
import { TariffsModule } from './modules/bioger-360/tariffs/tariffs.module';
import { TreatmentsModule } from './modules/bioger-360/treatments/treatments.module';
import { WasteRequestsModule } from './modules/bioger-360/waste-requests/waste-requests.module';
import { ClientPortalModule } from './modules/bioger-360/client-portal/client-portal.module';
import { DeliveryProposalsModule } from './modules/bioger-360/delivery-proposals/delivery-proposals.module';
import { SystemSettingsModule } from './modules/system-settings/system-settings.module';
import { AiModule } from './modules/ai/ai.module';
import { RouteSchedulingModule } from './modules/route-scheduling/route-scheduling.module';
import { SchedulingIntegrationModule } from './modules/bioger-360/scheduling-integration/scheduling-integration.module';
import { UserPreferencesModule } from './modules/user-preferences/user-preferences.module';
import { FormsModule } from './modules/forms/forms.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { OrganizationScopeInterceptor } from './common/organization-scope/organization-scope.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    ScheduleModule.forRoot(),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.get<string>('REDIS_URL') },
      }),
    }),
    PrismaModule,
    RedisModule,
    MailModule,
    AuthModule.forRootAsync({
      imports: [MailModule],
      inject: [PrismaService, MAIL_PORT, ConfigService],
      useFactory: (
        prisma: PrismaService,
        mailer: MailPort,
        config: ConfigService,
      ) => ({ auth: createAuth(prisma, mailer, config) }),
    }),
    ParametersModule,
    MembersModule,
    AuditModule,
    AreasModule,
    RolesModule,
    OrganizationsModule,
    OrganizationBrandingModule,
    OrganizationModulesModule,
    UsersModule,
    ZonesModule,
    DisposalSitesModule,
    WasteTypesModule,
    AxleConfigurationsModule,
    ScalesModule,
    ClientsModule,
    SiesaModule,
    TariffsModule,
    TreatmentsModule,
    SchedulingIntegrationModule,
    RouteSchedulingModule,
    WasteRequestsModule,
    ClientPortalModule,
    DeliveryProposalsModule,
    SystemSettingsModule,
    AiModule,
    UserPreferencesModule,
    FormsModule,
    NotificationsModule,
    PermissionsModule,
  ],
  controllers: [MeController, HealthController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: OrganizationScopeInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(RequestContextMiddleware)
      .exclude(
        {
          path: 'waste-requests/:wasteRequestId/documents',
          method: RequestMethod.POST,
        },
        {
          path: 'waste-requests/drafts/:draftId/documents',
          method: RequestMethod.POST,
        },
        {
          path: 'client-portal/organizations/:organizationId/drafts/:draftId/documents',
          method: RequestMethod.POST,
        },
        {
          path: 'client-portal/waste-requests/:id/documents',
          method: RequestMethod.POST,
        },
        {
          path: 'parameters/attribute-files',
          method: RequestMethod.POST,
        },
        {
          path: 'driver-portal/services/:id/collection',
          method: RequestMethod.POST,
        },
        {
          path: 'driver-portal/vehicle/documents/:type',
          method: RequestMethod.POST,
        },
        {
          path: 'vehicles/:id/documents/:type',
          method: RequestMethod.POST,
        },
        {
          path: 'ai/ocr/vehicle-registration-card',
          method: RequestMethod.POST,
        },
        {
          path: 'vehicles/:id/technical-sheet',
          method: RequestMethod.PUT,
        },
      )
      .forRoutes('*');
  }
}
