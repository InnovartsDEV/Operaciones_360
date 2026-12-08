import { createZodDto } from 'nestjs-zod';
import { wasteTypeListQuerySchema } from '@repo/shared';

export class WasteTypeListQueryDto extends createZodDto(
  wasteTypeListQuerySchema,
) {}
