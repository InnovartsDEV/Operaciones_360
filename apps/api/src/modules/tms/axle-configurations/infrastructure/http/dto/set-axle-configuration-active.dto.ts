import { createZodDto } from 'nestjs-zod';
import { setAxleConfigurationActiveSchema } from '@repo/shared';

export class SetAxleConfigurationActiveDto extends createZodDto(
  setAxleConfigurationActiveSchema,
) {}
