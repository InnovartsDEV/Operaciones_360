import { createZodDto } from 'nestjs-zod';
import {
  createClientDriverSchema,
  createClientVehicleSchema,
  setClientFleetActiveSchema,
  updateClientDriverSchema,
  updateClientVehicleSchema,
} from '@repo/shared';

export class CreateClientVehicleDto extends createZodDto(
  createClientVehicleSchema,
) {}
export class UpdateClientVehicleDto extends createZodDto(
  updateClientVehicleSchema,
) {}
export class CreateClientDriverDto extends createZodDto(
  createClientDriverSchema,
) {}
export class UpdateClientDriverDto extends createZodDto(
  updateClientDriverSchema,
) {}
export class SetClientFleetActiveDto extends createZodDto(
  setClientFleetActiveSchema,
) {}
