import { calendarDateSchema } from '@repo/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const fixedRouteWasteTypesQuerySchema = z.object({
  clientId: z.string().min(1),
  date: calendarDateSchema,
});

export class FixedRouteWasteTypesQueryDto extends createZodDto(
  fixedRouteWasteTypesQuerySchema,
) {}
