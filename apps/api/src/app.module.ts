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
import { PrismaModule } from './modules/platform/prisma/prisma.module';
import { PrismaService } from './modules/platform/prisma/prisma.service';
import { RedisModule } from './modules/platform/redis/redis.module';
import { MailModule } from './modules/platform/mail/mail.module';
import { MAIL_PORT } from './modules/platform/mail/domain/ports/mail.port';
import type { MailPort } from './modules/platform/mail/domain/ports/mail.port';
import { createAuth } from './lib/Auth';
import { validateEnv } from './config/env.validation';
import { MeController } from './modules/core/auth/auth.controller';
import { HealthController } from './modules/platform/health/health.controller';
import { ParametersModule } from './modules/core/parameters/parameters.module';
import { MembersModule } from './modules/core/members/members.module';
import { AuditModule } from './modules/core/audit/audit.module';
import { AreasModule } from './modules/core/areas/areas.module';
import { RolesModule } from './modules/core/roles/roles.module';
import { OrganizationsModule } from './modules/core/organizations/organizations.module';
import { OrganizationBrandingModule } from './modules/core/organization-branding/organization-branding.module';
import { OrganizationModulesModule } from './modules/core/organization-modules/organization-modules.module';
import { UsersModule } from './modules/core/users/users.module';
import { ZonesModule } from './modules/core/zones/zones.module';
import { DisposalSitesModule } from './modules/tms/disposal-sites/disposal-sites.module';
import { WasteTypesModule } from './modules/tms/waste-types/waste-types.module';
import { AxleConfigurationsModule } from './modules/tms/axle-configurations/axle-configurations.module';
import { ScalesModule } from './modules/yms/scales/scales.module';
import { ClientsModule } from './modules/tms/clients/clients.module';
import { SiesaModule } from './modules/integrations/siesa/siesa.module';
import { TariffsModule } from './modules/tms/tariffs/tariffs.module';
import { TreatmentsModule } from './modules/waste/treatments/treatments.module';
import { WasteOrderRulesModule } from './modules/waste/order-rules/waste-order-rules.module';
import { WasteOrdersModule } from './modules/waste/orders/waste-orders.module';
import { WasteProfilesModule } from './modules/waste/profiles/waste-profiles.module';
import { WasteTariffRulesModule } from './modules/waste/tariff-rules/waste-tariff-rules.module';
import { WasteDisposalSiteLinksModule } from './modules/waste/disposal-site-links/waste-disposal-site-links.module';
import { WasteSchedulingModule } from './modules/waste/scheduling-adapters/waste-scheduling.module';
import { WasteGeneratorsModule } from './modules/waste/generators/waste-generators.module';
import { WasteRequestsModule } from './modules/pom/waste-requests/waste-requests.module';
import { ClientPortalModule } from './modules/pom/client-portal/client-portal.module';
import { DeliveryProposalsModule } from './modules/yms/delivery-proposals/delivery-proposals.module';
import { SystemSettingsModule } from './modules/core/system-settings/system-settings.module';
import { AiModule } from './modules/core/ai/ai.module';
import { AiToolsHostModule } from './modules/core/ai/ai-tools-host.module';
import { WasteAiToolsModule } from './modules/waste/ai-tools/waste-ai-tools.module';
import { DisposalSiteAiToolsModule } from './modules/tms/disposal-sites/ai/disposal-site-ai-tools.module';
import { RouteSchedulingModule } from './modules/tms/route-scheduling.module';
import { SchedulingIntegrationModule } from './modules/pom/scheduling-integration/scheduling-integration.module';
import { UserPreferencesModule } from './modules/core/user-preferences/user-preferences.module';
import { FormsModule } from './modules/core/forms/forms.module';
import { NotificationsModule } from './modules/core/notifications/notifications.module';
import { PermissionsModule } from './modules/core/permissions/permissions.module';
import { LegacyRouteMiddleware } from './common/legacy-routes/legacy-route.middleware';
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
    WasteOrderRulesModule,
    WasteOrdersModule,
    WasteProfilesModule,
    WasteTariffRulesModule,
    WasteDisposalSiteLinksModule,
    WasteSchedulingModule,
    WasteGeneratorsModule,
    SchedulingIntegrationModule,
    RouteSchedulingModule,
    WasteRequestsModule,
    ClientPortalModule,
    DeliveryProposalsModule,
    SystemSettingsModule,
    AiToolsHostModule,
    AiModule,
    WasteAiToolsModule,
    DisposalSiteAiToolsModule,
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
          path: 'orders/:wasteRequestId/documents',
          method: RequestMethod.POST,
        },
        {
          path: 'waste-requests/:wasteRequestId/documents',
          method: RequestMethod.POST,
        },
        {
          path: 'orders/drafts/:draftId/documents',
          method: RequestMethod.POST,
        },
        {
          path: 'waste-requests/drafts/:draftId/documents',
          method: RequestMethod.POST,
        },
        {
          path: 'customer-portal/organizations/:organizationId/drafts/:draftId/documents',
          method: RequestMethod.POST,
        },
        {
          path: 'client-portal/organizations/:organizationId/drafts/:draftId/documents',
          method: RequestMethod.POST,
        },
        {
          path: 'customer-portal/waste-requests/:id/documents',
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
    consumer.apply(LegacyRouteMiddleware).forRoutes('{*path}');
  }
}
