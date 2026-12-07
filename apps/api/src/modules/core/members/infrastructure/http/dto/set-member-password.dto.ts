import { createZodDto } from 'nestjs-zod';
import { setMemberPasswordSchema } from '@repo/shared';

export class SetMemberPasswordDto extends createZodDto(
  setMemberPasswordSchema,
) {}
