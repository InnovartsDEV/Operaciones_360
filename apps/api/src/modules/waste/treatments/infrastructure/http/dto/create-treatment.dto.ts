import { createZodDto } from 'nestjs-zod';
import { createTreatmentSchema } from '@repo/shared';

export class CreateTreatmentDto extends createZodDto(createTreatmentSchema) {}
