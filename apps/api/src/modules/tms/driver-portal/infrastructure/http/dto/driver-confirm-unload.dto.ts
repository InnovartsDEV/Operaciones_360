import { createZodDto } from 'nestjs-zod';
import { driverConfirmUnloadSchema } from '@repo/shared';

export class DriverConfirmUnloadDto extends createZodDto(
  driverConfirmUnloadSchema,
) {}
