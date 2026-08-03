import { createZodDto } from 'nestjs-zod';
import { createMemberAccountSchema } from '@repo/shared';

export class CreateMemberAccountDto extends createZodDto(
  createMemberAccountSchema,
) {}
