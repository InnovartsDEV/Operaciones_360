import { calendarDateSchema } from '@repo/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const fixedRouteWasteTypesQuerySchema = z.object({
  clientId: z.string().min(1),
  date: calendarDateSchema,
  search: z.string().trim().max(100).optional(),
  ids: z
    .string()
    .optional()
    .transform((value) =>
      value === undefined
        ? undefined
        : value
            .split(',')
            .map((id) => id.trim())
            .filter((id) => id.length > 0)
            .slice(0, 200),
    ),
  offset: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export class FixedRouteWasteTypesQueryDto extends createZodDto(
  fixedRouteWasteTypesQuerySchema,
) {}
