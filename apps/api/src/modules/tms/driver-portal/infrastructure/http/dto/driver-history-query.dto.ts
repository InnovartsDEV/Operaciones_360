import { createZodDto } from 'nestjs-zod';
import { driverHistoryQuerySchema } from '@repo/shared';

export class DriverHistoryQueryDto extends createZodDto(
  driverHistoryQuerySchema,
) {}
