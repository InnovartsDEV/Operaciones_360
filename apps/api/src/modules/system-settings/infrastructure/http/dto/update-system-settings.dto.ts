import { createZodDto } from 'nestjs-zod';
import { updateSystemSettingsSchema } from '@repo/shared';

export class UpdateSystemSettingsDto extends createZodDto(
  updateSystemSettingsSchema,
) {}
