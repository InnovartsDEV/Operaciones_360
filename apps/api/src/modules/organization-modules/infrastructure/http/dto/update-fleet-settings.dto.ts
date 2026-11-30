import { createZodDto } from 'nestjs-zod';
import { updateFleetSettingsSchema } from '@repo/shared';

export class UpdateFleetSettingsDto extends createZodDto(
  updateFleetSettingsSchema,
) {}
