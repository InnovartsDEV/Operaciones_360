import { createZodDto } from 'nestjs-zod';
import { updateAxleConfigurationSchema } from '@repo/shared';

export class UpdateAxleConfigurationDto extends createZodDto(
  updateAxleConfigurationSchema,
) {}
