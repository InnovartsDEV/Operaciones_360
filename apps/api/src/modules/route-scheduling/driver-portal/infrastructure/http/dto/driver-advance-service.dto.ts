import { createZodDto } from 'nestjs-zod';
import { driverAdvanceServiceSchema } from '@repo/shared';

export class DriverAdvanceServiceDto extends createZodDto(
  driverAdvanceServiceSchema,
) {}
