import { createZodDto } from 'nestjs-zod';
import { setTreatmentActiveSchema } from '@repo/shared';

export class SetTreatmentActiveDto extends createZodDto(
  setTreatmentActiveSchema,
) {}
