import { createZodDto } from 'nestjs-zod';
import { registerEntrySchema } from '@repo/shared';

export class RegisterEntryDto extends createZodDto(registerEntrySchema) {}
