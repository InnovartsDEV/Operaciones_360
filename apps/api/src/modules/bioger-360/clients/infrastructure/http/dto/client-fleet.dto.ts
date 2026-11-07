import { createZodDto } from 'nestjs-zod';
import {
  createClientDriverSchema,
  createClientVehicleSchema,
  createStaffClientVehicleSchema,
  setClientFleetActiveSchema,
  updateClientDriverSchema,
  updateClientVehicleSchema,
  updateStaffClientVehicleSchema,
} from '@repo/shared';

export class CreateClientVehicleDto extends createZodDto(
  createClientVehicleSchema,
) {}
export class UpdateClientVehicleDto extends createZodDto(
  updateClientVehicleSchema,
) {}
export class CreateStaffClientVehicleDto extends createZodDto(
  createStaffClientVehicleSchema,
) {}
export class UpdateStaffClientVehicleDto extends createZodDto(
  updateStaffClientVehicleSchema,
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
