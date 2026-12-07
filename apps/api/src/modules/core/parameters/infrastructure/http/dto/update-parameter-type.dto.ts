import { createZodDto } from 'nestjs-zod';
import { updateParameterTypeSchema } from '@repo/shared';

export class UpdateParameterTypeDto extends createZodDto(
  updateParameterTypeSchema,
) {}
