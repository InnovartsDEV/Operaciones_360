import { createZodDto } from 'nestjs-zod';
import { createTransportationCompanySchema } from '@repo/shared';

export class CreateTransportationCompanyDto extends createZodDto(
  createTransportationCompanySchema,
) {}
