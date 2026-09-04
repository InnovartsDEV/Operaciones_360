import { createZodDto } from 'nestjs-zod';
import { reassignVehicleSchema } from '@repo/shared';

export class ReassignVehicleDto extends createZodDto(reassignVehicleSchema) {}
