import { createZodDto } from 'nestjs-zod';
import { setFixedRouteActiveSchema } from '@repo/shared';

export class SetFixedRouteActiveDto extends createZodDto(
  setFixedRouteActiveSchema,
) {}
