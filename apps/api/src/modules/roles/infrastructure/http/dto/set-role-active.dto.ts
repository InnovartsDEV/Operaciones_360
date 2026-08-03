import { createZodDto } from 'nestjs-zod';
import { setRoleActiveSchema } from '@repo/shared';

export class SetRoleActiveDto extends createZodDto(setRoleActiveSchema) {}
