import { createZodDto } from 'nestjs-zod';
import { createFixedRouteSchema } from '@repo/shared';

export class CreateFixedRouteDto extends createZodDto(createFixedRouteSchema) {}
