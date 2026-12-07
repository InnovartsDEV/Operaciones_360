import { createZodDto } from 'nestjs-zod';
import { setParameterActiveSchema } from '@repo/shared';

export class SetParameterActiveDto extends createZodDto(
  setParameterActiveSchema,
) {}
