import { forwardRef, Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientsModule } from '../clients/clients.module';
import { TariffsModule } from '../tariffs/tariffs.module';
import { OrganizationsModule } from '../../organizations/organizations.module';
import { ParametersModule } from '../../parameters/parameters.module';
import { MailModule } from '../../mail/mail.module';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import {
  FileStorageService,
  MAX_DOCUMENT_SIZE_BYTES,
} from '../../../common/storage/file-storage.service';
import { WasteRequestsController } from './infrastructure/http/waste-requests.controller';
import { WasteRequestDocumentsController } from './infrastructure/http/waste-request-documents.controller';
import { PublicWasteRequestsController } from './infrastructure/http/public-waste-requests.controller';
import { WasteRequestNotificationSettingsController } from './infrastructure/http/waste-request-notification-settings.controller';
import { PrismaWasteRequestRepository } from './infrastructure/persistence/prisma-waste-request.repository';
import { PrismaWasteRequestDocumentRepository } from './infrastructure/persistence/prisma-waste-request-document.repository';
import { LocalCarteraCheckAdapter } from './infrastructure/persistence/local-cartera-check.adapter';
import { WasteRequestsService } from './application/waste-requests.service';
import { WasteRequestDocumentsService } from './application/waste-request-documents.service';
import { WasteRequestCatalogsService } from './application/waste-request-catalogs.service';
import { WasteRequestDraftsService } from './application/waste-request-drafts.service';
import { WasteRequestNotificationsService } from './application/waste-request-notifications.service';
import { FolioService } from './application/folio.service';
import { WASTE_REQUEST_REPOSITORY } from './domain/ports/waste-request.repository.port';
import { WASTE_REQUEST_DOCUMENT_REPOSITORY } from './domain/ports/waste-request-document.repository.port';
import { CARTERA_CHECK_PORT } from './domain/ports/cartera-check.port';
import { ClientPortalModule } from '../client-portal/client-portal.module';

@Module({
  imports: [
    ClientsModule,
    TariffsModule,
    OrganizationsModule,
    ParametersModule,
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
    // Scoped to this module's public controller only — every other route
    // stays ungated by rate limiting.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60000, limit: 20 }]),
    // Circular: ClientPortalModule needs WasteRequestsService for the
    // portal's list/get/respond calls, WasteRequestsService needs
    // CLIENT_PORTAL_PROVISIONING_PORT for the COTIZADA invite trigger.
    forwardRef(() => ClientPortalModule),
  ],
  controllers: [
    // Must come before WasteRequestsController: Nest/Express matches routes
    // in registration order, and WasteRequestsController's GET/PATCH ':id'
    // would otherwise shadow this static 'notification-settings' segment
    // (":id" happily matches the literal string "notification-settings").
    WasteRequestNotificationSettingsController,
    WasteRequestsController,
    WasteRequestDocumentsController,
    PublicWasteRequestsController,
  ],
  providers: [
    WasteRequestsService,
    WasteRequestDocumentsService,
    WasteRequestCatalogsService,
    WasteRequestDraftsService,
    WasteRequestNotificationsService,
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
  ],
  exports: [WasteRequestsService, WasteRequestDocumentsService],
})
export class WasteRequestsModule {}
