import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  MemberHasPermission,
  RequireActiveOrg,
} from '@thallesp/nestjs-better-auth';
import { VEHICLE_REGISTRATION_CARD_OCR_MAX_BYTES } from '@repo/shared';
import { VehicleRegistrationCardOcrService } from '../../application/ocr/vehicle-registration-card-ocr.service';
import { VEHICLE_REGISTRATION_CARD_MAX_IMAGES } from '../../domain/vehicle-registration-card';

@RequireActiveOrg()
@Controller('ai/ocr')
export class AiOcrController {
  constructor(
    private readonly registrationCardOcr: VehicleRegistrationCardOcrService,
  ) {}

  @MemberHasPermission({ permissions: { vehicle: ['update'] } })
  @Post('vehicle-registration-card')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FilesInterceptor('files', VEHICLE_REGISTRATION_CARD_MAX_IMAGES, {
      storage: memoryStorage(),
      limits: { fileSize: VEHICLE_REGISTRATION_CARD_OCR_MAX_BYTES },
    }),
  )
  extractVehicleRegistrationCard(
    @UploadedFiles() files: Express.Multer.File[] | undefined,
  ) {
    return this.registrationCardOcr.extract(files);
  }
}
