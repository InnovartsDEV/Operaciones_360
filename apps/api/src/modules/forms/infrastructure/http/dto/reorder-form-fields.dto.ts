import { createZodDto } from 'nestjs-zod';
import { reorderFormFieldsSchema } from '@repo/shared';

export class ReorderFormFieldsDto extends createZodDto(
  reorderFormFieldsSchema,
) {}
