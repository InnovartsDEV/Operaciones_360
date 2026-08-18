import { createZodDto } from 'nestjs-zod';
import { setVehicleActiveSchema } from '@repo/shared';

export class SetVehicleActiveDto extends createZodDto(setVehicleActiveSchema) {}
