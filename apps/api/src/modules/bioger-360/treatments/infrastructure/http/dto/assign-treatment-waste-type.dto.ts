import { createZodDto } from 'nestjs-zod';
import { assignTreatmentWasteTypeSchema } from '@repo/shared';

export class AssignTreatmentWasteTypeDto extends createZodDto(
  assignTreatmentWasteTypeSchema,
) {}
