import {
  BadRequestException,
  Inject,
  Injectable,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import {
  VEHICLE_REGISTRATION_CARD_OCR_MAX_BYTES,
  VEHICLE_REGISTRATION_CARD_OCR_MIME_TYPES,
  type VehicleRegistrationCardOcrResult,
} from '@repo/shared';
import {
  VISION_EXTRACTION_PORT,
  type VisionExtractionPort,
} from '../../domain/ports/vision-extraction.port';
import {
  VEHICLE_REGISTRATION_CARD_MAX_IMAGES,
  VEHICLE_REGISTRATION_CARD_SYSTEM_PROMPT,
  VEHICLE_REGISTRATION_CARD_USER_PROMPT,
  normalizeRegistrationCardOcr,
} from '../../domain/vehicle-registration-card';

@Injectable()
export class VehicleRegistrationCardOcrService {
  constructor(
    @Inject(VISION_EXTRACTION_PORT)
    private readonly vision: VisionExtractionPort,
  ) {}

  async extract(
    files: Express.Multer.File[] | undefined,
  ): Promise<VehicleRegistrationCardOcrResult> {
    const images = (files ?? []).filter((file) => file?.buffer?.length);
    if (images.length === 0) {
      throw new BadRequestException(
        'Adjunta la imagen de la tarjeta de propiedad.',
      );
    }
    if (images.length > VEHICLE_REGISTRATION_CARD_MAX_IMAGES) {
      throw new BadRequestException(
        'Adjunta como máximo dos imágenes: frente y reverso.',
      );
    }
    for (const file of images) {
      if (
        !(VEHICLE_REGISTRATION_CARD_OCR_MIME_TYPES as readonly string[]).includes(
          file.mimetype,
        )
      ) {
        throw new UnsupportedMediaTypeException(
          'Formato no soportado. Usa imágenes JPG, PNG o WEBP.',
        );
      }
      if (file.size > VEHICLE_REGISTRATION_CARD_OCR_MAX_BYTES) {
        throw new PayloadTooLargeException(
          'Cada imagen debe pesar como máximo 10 MB.',
        );
      }
    }

    const raw = await this.vision.extractJson({
      systemPrompt: VEHICLE_REGISTRATION_CARD_SYSTEM_PROMPT,
      userPrompt: VEHICLE_REGISTRATION_CARD_USER_PROMPT,
      images: images.map((file) => ({
        mimeType: file.mimetype,
        base64: file.buffer.toString('base64'),
      })),
    });
    return normalizeRegistrationCardOcr(raw);
  }
}
