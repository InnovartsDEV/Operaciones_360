import { createZodDto } from 'nestjs-zod';
import { fleetOwnerQuerySchema } from '@repo/shared';

export class FleetOwnerQueryDto extends createZodDto(fleetOwnerQuerySchema) {}
