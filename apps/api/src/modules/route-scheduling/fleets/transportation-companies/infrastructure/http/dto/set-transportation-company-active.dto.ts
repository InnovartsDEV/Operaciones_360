import { createZodDto } from 'nestjs-zod';
import { setTransportationCompanyActiveSchema } from '@repo/shared';

export class SetTransportationCompanyActiveDto extends createZodDto(
  setTransportationCompanyActiveSchema,
) {}
