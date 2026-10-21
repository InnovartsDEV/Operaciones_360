import { forwardRef, Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientsModule } from '../clients/clients.module';
import { SiesaModule } from '../siesa/siesa.module';
import { RouteSchedulingModule } from '../../route-scheduling/route-scheduling.module';
import { TariffsModule } from '../tariffs/tariffs.module';
import { TreatmentsModule } from '../treatments/treatments.module';
import { OrganizationsModule } from '../../organizations/organizations.module';
import { ParametersModule } from '../../parameters/parameters.module';
import { WasteTypesModule } from '../../parameters/waste-types/waste-types.module';
import { PrismaModule } from '../../prisma/prisma.module';
import { MailModule } from '../../mail/mail.module';
import { AuditModule } from '../../audit/audit.module';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import {
  FileStorageService,
  MAX_DOCUMENT_SIZE_BYTES,
} from '../../../common/storage/file-storage.service';
import { WasteRequestsController } from './infrastructure/http/waste-requests.controller';
import { WasteRequestDocumentsController } from './infrastructure/http/waste-request-documents.controller';
import { PublicWasteRequestsController } from './infrastructure/http/public-waste-requests.controller';
import { PublicQuotesController } from './infrastructure/http/public-quotes.controller';
import { WasteRequestNotificationSettingsController } from './infrastructure/http/waste-request-notification-settings.controller';
import { PrismaWasteRequestRepository } from './infrastructure/persistence/prisma-waste-request.repository';
import { PrismaWasteRequestDocumentRepository } from './infrastructure/persistence/prisma-waste-request-document.repository';
import { LocalCarteraCheckAdapter } from './infrastructure/persistence/local-cartera-check.adapter';
import { WasteRequestsService } from './application/waste-requests.service';
import { WasteRequestDocumentsService } from './application/waste-request-documents.service';
import { WasteRequestCatalogsService } from './application/waste-request-catalogs.service';
import { WasteRequestDraftsService } from './application/waste-request-drafts.service';
import { WasteRequestNotificationsService } from './application/waste-request-notifications.service';
import { PublicQuotesService } from './application/public-quotes.service';
import { QuoteAuthorizationDocumentsService } from './application/quote-authorization-documents.service';
import { FolioService } from './application/folio.service';
import { WASTE_REQUEST_REPOSITORY } from './domain/ports/waste-request.repository.port';
import { WASTE_REQUEST_DOCUMENT_REPOSITORY } from './domain/ports/waste-request-document.repository.port';
import { CARTERA_CHECK_PORT } from './domain/ports/cartera-check.port';
import { WASTE_REQUEST_REVALIDATION_PORT } from './domain/ports/waste-request-revalidation.port';
import { ClientPortalProvisioningModule } from '../client-portal/client-portal-provisioning.module';

@Module({
  imports: [
    ClientsModule,
    forwardRef(() => SiesaModule),
    TariffsModule,
    TreatmentsModule,
    OrganizationsModule,
    ParametersModule,
    WasteTypesModule,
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
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60000, limit: 20 }]),
    ClientPortalProvisioningModule,
    RouteSchedulingModule,
    AuditModule,
  ],
  controllers: [
    WasteRequestNotificationSettingsController,
    WasteRequestsController,
    WasteRequestDocumentsController,
    PublicWasteRequestsController,
    PublicQuotesController,
  ],
  providers: [
    WasteRequestsService,
    WasteRequestDocumentsService,
    WasteRequestCatalogsService,
    WasteRequestDraftsService,
    WasteRequestNotificationsService,
    PublicQuotesService,
    QuoteAuthorizationDocumentsService,
    FolioService,
    {
      provide: WASTE_REQUEST_REPOSITORY,
      useClass: PrismaWasteRequestRepository,
    },
    {
      provide: WASTE_REQUEST_DOCUMENT_REPOSITORY,
      useClass: PrismaWasteRequestDocumentRepository,
    },
    { provide: CARTERA_CHECK_PORT, useClass: LocalCarteraCheckAdapter },
    {
      provide: WASTE_REQUEST_REVALIDATION_PORT,
      useExisting: WasteRequestsService,
    },
  ],
  exports: [
    WasteRequestsService,
    WasteRequestDocumentsService,
    WasteRequestCatalogsService,
    QuoteAuthorizationDocumentsService,
    WASTE_REQUEST_REVALIDATION_PORT,
  ],
})
export class WasteRequestsModule {}
