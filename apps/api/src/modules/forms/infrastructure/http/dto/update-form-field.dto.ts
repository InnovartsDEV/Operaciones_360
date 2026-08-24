import { createZodDto } from 'nestjs-zod';
import { updateFormFieldSchema } from '@repo/shared';

export class UpdateFormFieldDto extends createZodDto(updateFormFieldSchema) {}
