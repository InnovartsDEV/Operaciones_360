import { createZodDto } from 'nestjs-zod';
import { createFormFieldSchema } from '@repo/shared';

export class CreateFormFieldDto extends createZodDto(createFormFieldSchema) {}
