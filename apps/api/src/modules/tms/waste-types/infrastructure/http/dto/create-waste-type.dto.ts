import { createZodDto } from 'nestjs-zod';
import { createWasteTypeSchema } from '@repo/shared';

export class CreateWasteTypeDto extends createZodDto(createWasteTypeSchema) {}
