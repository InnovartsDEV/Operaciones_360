import { createZodDto } from 'nestjs-zod';
import { recordScheduledServiceResultSchema } from '@repo/shared';

export class RecordScheduledServiceResultDto extends createZodDto(
  recordScheduledServiceResultSchema,
) {}
