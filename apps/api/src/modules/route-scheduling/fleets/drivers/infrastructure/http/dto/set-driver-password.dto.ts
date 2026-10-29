import { createZodDto } from 'nestjs-zod';
import { setDriverPasswordSchema } from '@repo/shared';

export class SetDriverPasswordDto extends createZodDto(
  setDriverPasswordSchema,
) {}
