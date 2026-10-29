import { createZodDto } from 'nestjs-zod';
import { setTreatmentWasteTypesSchema } from '@repo/shared';

export class SetTreatmentWasteTypesDto extends createZodDto(
  setTreatmentWasteTypesSchema,
) {}
