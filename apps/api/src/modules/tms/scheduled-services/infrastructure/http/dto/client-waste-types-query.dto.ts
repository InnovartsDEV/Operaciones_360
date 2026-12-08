import { calendarDateSchema } from '@repo/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const clientWasteTypesQuerySchema = z.object({
  clientId: z.string().min(1),
  serviceDate: calendarDateSchema,
});

export class ClientWasteTypesQueryDto extends createZodDto(
  clientWasteTypesQuerySchema,
) {}
