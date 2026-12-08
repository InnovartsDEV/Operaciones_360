import { createZodDto } from 'nestjs-zod';
import { setClientActiveSchema } from '@repo/shared';

export class SetClientActiveDto extends createZodDto(setClientActiveSchema) {}
