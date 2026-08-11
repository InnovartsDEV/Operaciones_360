import { createZodDto } from 'nestjs-zod';
import { updateOrganizationBrandingSchema } from '@repo/shared';

export class UpdateOrganizationBrandingDto extends createZodDto(
  updateOrganizationBrandingSchema,
) {}
