import { Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { FileStorageModule } from '../../../common/storage/file-storage.module';
import {
  FileStorageService,
  MAX_DOCUMENT_SIZE_BYTES,
} from '../../../common/storage/file-storage.service';
import { RouteSchedulingModule } from '../../route-scheduling/route-scheduling.module';
import { WasteRequestsModule } from '../waste-requests/waste-requests.module';
import { ClientPortalController } from './infrastructure/http/client-portal.controller';
import { ClientPortalService } from './application/client-portal.service';

@Module({
  imports: [
    WasteRequestsModule,
    RouteSchedulingModule,
    FileStorageModule,
    MulterModule.registerAsync({
      imports: [FileStorageModule],
      inject: [FileStorageService],
      useFactory: (fileStorage: FileStorageService) => ({
        storage: fileStorage.storage(),
        limits: { fileSize: MAX_DOCUMENT_SIZE_BYTES },
      }),
    }),
  ],
  controllers: [ClientPortalController],
  providers: [ClientPortalService],
})
export class ClientPortalModule {}
