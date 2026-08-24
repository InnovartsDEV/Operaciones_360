import { createZodDto } from 'nestjs-zod';
import { setFormActiveSchema } from '@repo/shared';

export class SetFormActiveDto extends createZodDto(setFormActiveSchema) {}
