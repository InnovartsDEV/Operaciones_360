import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { PARAMETER_LIST_MAX_PAGE_SIZE } from '@repo/shared';

export const axleConfigurationListQuerySchema = z.object({
  vehicleTypeId: z.uuid().optional(),
  active: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['designacion', 'createdAt']).default('designacion'),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(PARAMETER_LIST_MAX_PAGE_SIZE)
    .default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export class AxleConfigurationListQueryDto extends createZodDto(
  axleConfigurationListQuerySchema,
) {}
