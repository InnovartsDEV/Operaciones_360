import { createZodDto } from 'nestjs-zod';
import { updateFormSchema } from '@repo/shared';

export class UpdateFormDto extends createZodDto(updateFormSchema) {}
