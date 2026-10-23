import { createZodDto } from 'nestjs-zod';
import { registerClientArrivalSchema } from '@repo/shared';

export class RegisterClientArrivalDto extends createZodDto(
  registerClientArrivalSchema,
) {}
