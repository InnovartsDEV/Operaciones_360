import { createZodDto } from 'nestjs-zod';
import { updateVehicleSchema } from '@repo/shared';

export class UpdateVehicleDto extends createZodDto(updateVehicleSchema) {}
