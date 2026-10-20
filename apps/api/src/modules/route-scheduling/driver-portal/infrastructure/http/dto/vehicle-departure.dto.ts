import { createZodDto } from 'nestjs-zod';
import { vehicleDepartureSchema } from '@repo/shared';

export class VehicleDepartureDto extends createZodDto(vehicleDepartureSchema) {}
