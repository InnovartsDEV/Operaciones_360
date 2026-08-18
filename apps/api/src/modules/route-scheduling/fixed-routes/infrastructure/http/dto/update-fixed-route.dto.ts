import { createZodDto } from 'nestjs-zod';
import { updateFixedRouteSchema } from '@repo/shared';

export class UpdateFixedRouteDto extends createZodDto(updateFixedRouteSchema) {}
