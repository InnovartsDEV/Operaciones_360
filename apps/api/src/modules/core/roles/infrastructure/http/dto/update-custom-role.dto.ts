import { createZodDto } from 'nestjs-zod';
import { updateCustomRoleSchema } from '@repo/shared';

export class UpdateCustomRoleDto extends createZodDto(updateCustomRoleSchema) {}
