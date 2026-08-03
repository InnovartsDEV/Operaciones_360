import { createZodDto } from 'nestjs-zod';
import { createParameterTypeSchema } from '@repo/shared';

export class CreateParameterTypeDto extends createZodDto(
  createParameterTypeSchema,
) {}
