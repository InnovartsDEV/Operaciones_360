import { createZodDto } from 'nestjs-zod';
import { setDriverActiveSchema } from '@repo/shared';

export class SetDriverActiveDto extends createZodDto(setDriverActiveSchema) {}
