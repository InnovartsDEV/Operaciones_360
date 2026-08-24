import { createZodDto } from 'nestjs-zod';
import { submitFormSchema } from '@repo/shared';

export class SubmitFormDto extends createZodDto(submitFormSchema) {}
