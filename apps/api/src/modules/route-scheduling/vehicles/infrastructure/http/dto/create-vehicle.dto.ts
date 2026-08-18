import { createZodDto } from 'nestjs-zod';
import { createVehicleSchema } from '@repo/shared';

export class CreateVehicleDto extends createZodDto(createVehicleSchema) {}
