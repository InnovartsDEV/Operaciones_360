import { createZodDto } from 'nestjs-zod';
import { updateDriverCrewMemberSchema } from '@repo/shared';

export class UpdateDriverCrewMemberDto extends createZodDto(
  updateDriverCrewMemberSchema,
) {}
