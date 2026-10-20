import { calendarDateSchema } from '@repo/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const vehiclesAvailabilityQuerySchema = z.object({
  date: calendarDateSchema,
  pickupTime: z.string().optional(),
});

export class VehiclesAvailabilityQueryDto extends createZodDto(
  vehiclesAvailabilityQuerySchema,
) {}
