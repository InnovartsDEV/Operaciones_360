import { createZodDto } from 'nestjs-zod';
import { createCustomRoleSchema } from '@repo/shared';

export class CreateCustomRoleDto extends createZodDto(createCustomRoleSchema) {}
