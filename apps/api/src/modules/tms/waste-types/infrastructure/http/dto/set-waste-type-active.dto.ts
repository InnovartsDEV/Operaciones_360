import { createZodDto } from 'nestjs-zod';
import { setWasteTypeActiveSchema } from '@repo/shared';

export class SetWasteTypeActiveDto extends createZodDto(
  setWasteTypeActiveSchema,
) {}
