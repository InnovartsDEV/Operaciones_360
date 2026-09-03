import { createZodDto } from 'nestjs-zod';
import { createDriverCrewMemberSchema } from '@repo/shared';

export class CreateDriverCrewMemberDto extends createZodDto(
  createDriverCrewMemberSchema,
) {}
