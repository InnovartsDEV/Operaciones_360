import { createZodDto } from 'nestjs-zod';
import { createVehicleAssignmentSchema } from '@repo/shared';

export class CreateVehicleAssignmentDto extends createZodDto(
  createVehicleAssignmentSchema,
) {}
