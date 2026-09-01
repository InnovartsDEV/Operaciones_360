import { createZodDto } from 'nestjs-zod';
import { updateScheduledServicePrioritySchema } from '@repo/shared';

export class UpdateScheduledServicePriorityDto extends createZodDto(
  updateScheduledServicePrioritySchema,
) {}
