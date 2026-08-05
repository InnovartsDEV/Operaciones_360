import { createZodDto } from 'nestjs-zod';
import { createWasteRequestSchema } from '@repo/shared';

export class CreateWasteRequestDto extends createZodDto(
  createWasteRequestSchema,
) {}
