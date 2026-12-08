import { createZodDto } from 'nestjs-zod';
import { vehicleAvailabilityQuerySchema } from '@repo/shared';

export class CheckVehicleAvailabilityDto extends createZodDto(
  vehicleAvailabilityQuerySchema,
) {}
