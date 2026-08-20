import { createZodDto } from 'nestjs-zod';
import { updateUserPreferencesSchema } from '@repo/shared';

export class UpdateUserPreferencesDto extends createZodDto(
  updateUserPreferencesSchema,
) {}
