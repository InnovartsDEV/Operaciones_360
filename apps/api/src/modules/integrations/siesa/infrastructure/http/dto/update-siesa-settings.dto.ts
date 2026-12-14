import { createZodDto } from 'nestjs-zod';
import { updateSiesaSettingsSchema } from '@repo/shared';

export class UpdateSiesaSettingsDto extends createZodDto(
  updateSiesaSettingsSchema,
) {}
