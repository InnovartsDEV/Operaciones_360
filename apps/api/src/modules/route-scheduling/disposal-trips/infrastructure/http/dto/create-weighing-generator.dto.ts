import { createZodDto } from 'nestjs-zod';
import { createGeneratorSchema } from '@repo/shared';

export class CreateWeighingGeneratorDto extends createZodDto(
  createGeneratorSchema,
) {}
