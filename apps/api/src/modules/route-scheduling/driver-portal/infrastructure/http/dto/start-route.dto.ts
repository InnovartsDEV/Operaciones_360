import { createZodDto } from 'nestjs-zod';
import { startRouteSchema } from '@repo/shared';

export class StartRouteDto extends createZodDto(startRouteSchema) {}
