import { AdminTemplateEngineSettingsController } from '../../integrations/template-engine/infrastructure/http/admin-template-engine-settings.controller';
import { TemplateEngineSettingsService } from '../../integrations/template-engine/infrastructure/template-engine-settings.service';
import { ClientPortalProvisioningModule } from '../client-portal/client-portal-provisioning.module';
import { AxleConfigurationsModule } from '../../tms/axle-configurations/axle-configurations.module';
import { forwardRef, Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ClientsModule } from '../../tms/clients/clients.module';
import { SiesaModule } from '../../integrations/siesa/siesa.module';
import { RouteSchedulingModule } from '../../tms/route-scheduling.module';
import { TariffsModule } from '../../tms/tariffs/tariffs.module';
import { ParametersModule } from '../../core/parameters/parameters.module';
import { WasteTypesModule } from '../../tms/waste-types/waste-types.module';
import { PrismaModule } from '../../platform/prisma/prisma.module';
import { MailModule } from '../../platform/mail/mail.module';
import { AuditModule } from '../../core/audit/audit.module';
import { DeliveryProposalsCoreModule } from '../../yms/delivery-proposals/delivery-proposals-core.module';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import {
  FileStorageService,
  MAX_DOCUMENT_SIZE_BYTES,
} from '../../../common/storage/file-storage.service';
import { WasteRequestsController } from './infrastructure/http/waste-requests.controller';
import { WasteRequestDocumentsController } from './infrastructure/http/waste-request-documents.controller';
import { WasteRequestNotificationSettingsController } from './infrastructure/http/waste-request-notification-settings.controller';
import { PrismaWasteRequestRepository } from './infrastructure/persistence/prisma-waste-request.repository';
import { PrismaWasteRequestDocumentRepository } from './infrastructure/persistence/prisma-waste-request-document.repository';
import { LocalCarteraCheckAdapter } from '../../integrations/siesa/infrastructure/cartera/local-cartera-check.adapter';
import { HttpTemplateEngineAdapter } from '../../integrations/template-engine/infrastructure/http-template-engine.adapter';
import { WasteRequestsService } from './application/waste-requests.service';
import { WasteRequestDocumentsService } from './application/waste-request-documents.service';
import { WasteRequestCatalogsService } from './application/waste-request-catalogs.service';
import { WasteRequestDraftsService } from './application/waste-request-drafts.service';
import { WasteRequestNotificationsService } from './application/waste-request-notifications.service';
import { WasteRequestProgressService } from './application/waste-request-progress.service';
import { QuoteAuthorizationDocumentsService } from './application/quote-authorization-documents.service';
import { QuoteDocumentGenerationService } from './application/quote-document-generation.service';
import { FolioService } from './application/folio.service';
import { ClientTariffGenerationService } from './application/client-tariff-generation.service';
import { WASTE_REQUEST_REPOSITORY } from './domain/ports/waste-request.repository.port';
import { WASTE_REQUEST_DOCUMENT_REPOSITORY } from './domain/ports/waste-request-document.repository.port';
import { CARTERA_CHECK_PORT } from './domain/ports/cartera-check.port';
import { TEMPLATE_ENGINE_PORT } from './domain/ports/template-engine.port';
import { WASTE_REQUEST_REVALIDATION_PORT } from './domain/ports/waste-request-revalidation.port';
import { CLIENT_TARIFF_GENERATION_REPOSITORY } from './domain/ports/client-tariff-generation.repository.port';
import { PrismaClientTariffGenerationRepository } from './infrastructure/persistence/prisma-client-tariff-generation.repository';

import { DeliveryWindowExpiryScheduler } from './application/delivery-window-expiry.scheduler';

import { OrderWorkflowModule } from '../order-workflow/order-workflow.module';

@Module({
  imports: [
    OrderWorkflowModule,
    ClientsModule,
    forwardRef(() => SiesaModule),
    TariffsModule,
    ParametersModule,
    WasteTypesModule,
    AxleConfigurationsModule,
    PrismaModule,
    MailModule,
    FileStorageModule,
    MulterModule.registerAsync({
      imports: [FileStorageModule],
      inject: [FileStorageService],
      useFactory: (fileStorage: FileStorageService) => ({
        storage: fileStorage.storage(),
        limits: { fileSize: MAX_DOCUMENT_SIZE_BYTES },
      }),
    }),
    RouteSchedulingModule,
    AuditModule,
    DeliveryProposalsCoreModule,
    ClientPortalProvisioningModule,
  ],
  controllers: [
    WasteRequestNotificationSettingsController,
    WasteRequestsController,
    WasteRequestDocumentsController,
    AdminTemplateEngineSettingsController,
  ],
  providers: [
    WasteRequestsService,
    DeliveryWindowExpiryScheduler,
    WasteRequestDocumentsService,
    WasteRequestCatalogsService,
    WasteRequestDraftsService,
    WasteRequestNotificationsService,
    WasteRequestProgressService,
    QuoteAuthorizationDocumentsService,
    QuoteDocumentGenerationService,
    ClientTariffGenerationService,
    FolioService,
    {
      provide: WASTE_REQUEST_REPOSITORY,
      useClass: PrismaWasteRequestRepository,
    },
    {
      provide: WASTE_REQUEST_DOCUMENT_REPOSITORY,
      useClass: PrismaWasteRequestDocumentRepository,
    },
    {
      provide: CLIENT_TARIFF_GENERATION_REPOSITORY,
      useClass: PrismaClientTariffGenerationRepository,
    },
    { provide: CARTERA_CHECK_PORT, useClass: LocalCarteraCheckAdapter },
    { provide: TEMPLATE_ENGINE_PORT, useClass: HttpTemplateEngineAdapter },
    TemplateEngineSettingsService,
    {
      provide: WASTE_REQUEST_REVALIDATION_PORT,
      useExisting: WasteRequestsService,
    },
  ],
  exports: [
    WasteRequestsService,
    WasteRequestProgressService,
    WasteRequestDocumentsService,
    WasteRequestCatalogsService,
    WasteRequestDraftsService,
    QuoteAuthorizationDocumentsService,
    WASTE_REQUEST_REVALIDATION_PORT,
    CARTERA_CHECK_PORT,
  ],
})
export class WasteRequestsModule {}
