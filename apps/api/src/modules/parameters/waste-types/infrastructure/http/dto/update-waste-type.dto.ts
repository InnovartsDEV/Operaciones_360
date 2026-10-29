import { createZodDto } from 'nestjs-zod';
import { updateWasteTypeSchema } from '@repo/shared';

export class UpdateWasteTypeDto extends createZodDto(updateWasteTypeSchema) {}
