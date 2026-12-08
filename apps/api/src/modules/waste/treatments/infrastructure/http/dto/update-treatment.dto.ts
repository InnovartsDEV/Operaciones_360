import { createZodDto } from 'nestjs-zod';
import { updateTreatmentSchema } from '@repo/shared';

export class UpdateTreatmentDto extends createZodDto(updateTreatmentSchema) {}
