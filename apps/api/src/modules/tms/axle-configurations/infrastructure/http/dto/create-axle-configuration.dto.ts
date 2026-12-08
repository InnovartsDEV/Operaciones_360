import { createZodDto } from 'nestjs-zod';
import { createAxleConfigurationSchema } from '@repo/shared';

export class CreateAxleConfigurationDto extends createZodDto(
  createAxleConfigurationSchema,
) {}
