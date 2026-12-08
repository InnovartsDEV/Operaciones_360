import { createZodDto } from 'nestjs-zod';
import { updateOrganizationWeighingSchema } from '@repo/shared';

export class UpdateWeighingSettingsDto extends createZodDto(
  updateOrganizationWeighingSchema,
) {}
