import { createZodDto } from 'nestjs-zod';
import { createScheduledServiceSchema } from '@repo/shared';

export class CreateScheduledServiceDto extends createZodDto(
  createScheduledServiceSchema,
) {}
