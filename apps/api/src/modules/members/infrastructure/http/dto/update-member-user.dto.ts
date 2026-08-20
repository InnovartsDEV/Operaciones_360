import { createZodDto } from 'nestjs-zod';
import { updateMemberUserSchema } from '@repo/shared';

export class UpdateMemberUserDto extends createZodDto(updateMemberUserSchema) {}
