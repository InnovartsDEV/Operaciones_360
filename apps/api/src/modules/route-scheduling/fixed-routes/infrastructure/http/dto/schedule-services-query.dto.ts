import { createZodDto } from 'nestjs-zod';
import {
  scheduleServicesQuerySchema,
  scheduleWeekSummaryQuerySchema,
} from '@repo/shared';

export class ScheduleServicesQueryDto extends createZodDto(
  scheduleServicesQuerySchema,
) {}

export class ScheduleWeekSummaryQueryDto extends createZodDto(
  scheduleWeekSummaryQuerySchema,
) {}
