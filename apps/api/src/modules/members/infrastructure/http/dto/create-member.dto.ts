import { createZodDto } from 'nestjs-zod';
import { createMemberSchema } from '@repo/shared';

export class CreateMemberDto extends createZodDto(createMemberSchema) {}
