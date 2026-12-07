import { createZodDto } from 'nestjs-zod';
import {
  permissionCheckQuerySchema,
  permissionCheckSchema,
} from '@repo/shared';

export class PermissionCheckDto extends createZodDto(permissionCheckSchema) {}

export class PermissionCheckQueryDto extends createZodDto(
  permissionCheckQuerySchema,
) {}
