import { createZodDto } from 'nestjs-zod';
import { updateScheduledServiceStatusSchema } from '@repo/shared';

export class UpdateScheduledServiceStatusDto extends createZodDto(
  updateScheduledServiceStatusSchema,
) {}
