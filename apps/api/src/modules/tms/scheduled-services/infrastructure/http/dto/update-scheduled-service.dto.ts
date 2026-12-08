import { createZodDto } from 'nestjs-zod';
import { updateScheduledServiceSchema } from '@repo/shared';

export class UpdateScheduledServiceDto extends createZodDto(
  updateScheduledServiceSchema,
) {}
