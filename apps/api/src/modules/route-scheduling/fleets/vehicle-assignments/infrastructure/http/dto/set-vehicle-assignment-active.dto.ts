import { createZodDto } from 'nestjs-zod';
import { setVehicleAssignmentActiveSchema } from '@repo/shared';

export class SetVehicleAssignmentActiveDto extends createZodDto(
  setVehicleAssignmentActiveSchema,
) {}
