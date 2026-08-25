import { createZodDto } from 'nestjs-zod';
import { updateTransportationCompanySchema } from '@repo/shared';

export class UpdateTransportationCompanyDto extends createZodDto(
  updateTransportationCompanySchema,
) {}
