import { createZodDto } from 'nestjs-zod';
import { organizationListQuerySchema } from '@repo/shared';

export class OrganizationListQueryDto extends createZodDto(
  organizationListQuerySchema,
) {}
