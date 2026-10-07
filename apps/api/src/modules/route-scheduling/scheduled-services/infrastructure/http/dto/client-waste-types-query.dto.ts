import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const clientWasteTypesQuerySchema = z.object({
  clientId: z.string().min(1),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export class ClientWasteTypesQueryDto extends createZodDto(
  clientWasteTypesQuerySchema,
) {}
