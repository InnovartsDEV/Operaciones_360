import { createZodDto } from 'nestjs-zod';
import { updateVehicleAssignmentSchema } from '@repo/shared';

export class UpdateVehicleAssignmentDto extends createZodDto(
  updateVehicleAssignmentSchema,
) {}
