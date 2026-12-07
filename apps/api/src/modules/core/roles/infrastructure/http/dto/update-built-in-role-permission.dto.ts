import { createZodDto } from 'nestjs-zod';
import { updateBuiltInRolePermissionSchema } from '@repo/shared';

export class UpdateBuiltInRolePermissionDto extends createZodDto(
  updateBuiltInRolePermissionSchema,
) {}
