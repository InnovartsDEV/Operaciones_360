import { createZodDto } from 'nestjs-zod';
import { setAreaActiveSchema } from '@repo/shared';

export class SetAreaActiveDto extends createZodDto(setAreaActiveSchema) {}
