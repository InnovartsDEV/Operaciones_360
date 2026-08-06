import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { ThrottlerModule } from '@nestjs/throttler';
import { ClientsModule } from '../clients/clients.module';
import { OrganizationsModule } from '../../organizations/organizations.module';
import { ParametersModule } from '../../parameters/parameters.module';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import {
  FileStorageService,
  MAX_DOCUMENT_SIZE_BYTES,
} from '../../../common/storage/file-storage.service';
import { WasteRequestsController } from './infrastructure/http/waste-requests.controller';
import { WasteRequestDocumentsController } from './infrastructure/http/waste-request-documents.controller';
import { PublicWasteRequestsController } from './infrastructure/http/public-waste-requests.controller';
import { PrismaWasteRequestRepository } from './infrastructure/persistence/prisma-waste-request.repository';
import { PrismaWasteRequestDocumentRepository } from './infrastructure/persistence/prisma-waste-request-document.repository';
import { LocalCarteraCheckAdapter } from './infrastructure/persistence/local-cartera-check.adapter';
import { WasteRequestsService } from './application/waste-requests.service';
import { WasteRequestDocumentsService } from './application/waste-request-documents.service';
import { WasteRequestCatalogsService } from './application/waste-request-catalogs.service';
import { WasteRequestDraftsService } from './application/waste-request-drafts.service';
import { FolioService } from './application/folio.service';
import { WASTE_REQUEST_REPOSITORY } from './domain/ports/waste-request.repository.port';
import { WASTE_REQUEST_DOCUMENT_REPOSITORY } from './domain/ports/waste-request-document.repository.port';
import { CARTERA_CHECK_PORT } from './domain/ports/cartera-check.port';

@Module({
  imports: [
    ClientsModule,
    OrganizationsModule,
    ParametersModule,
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
  ],
  controllers: [
    WasteRequestsController,
    WasteRequestDocumentsController,
    PublicWasteRequestsController,
  ],
  providers: [
    WasteRequestsService,
    WasteRequestDocumentsService,
    WasteRequestCatalogsService,
    WasteRequestDraftsService,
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
  exports: [WasteRequestsService],
})
export class WasteRequestsModule {}
