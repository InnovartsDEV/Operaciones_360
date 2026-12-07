import { createZodDto } from 'nestjs-zod';
import { createFormSchema } from '@repo/shared';

export class CreateFormDto extends createZodDto(createFormSchema) {}
