import { createZodDto } from 'nestjs-zod';
import { registerExitSchema } from '@repo/shared';

export class RegisterExitDto extends createZodDto(registerExitSchema) {}
