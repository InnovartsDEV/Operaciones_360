import { createZodDto } from 'nestjs-zod';
import { updateOrganizationModulesSchema } from '@repo/shared';

export class UpdateOrganizationModulesDto extends createZodDto(
  updateOrganizationModulesSchema,
) {}
