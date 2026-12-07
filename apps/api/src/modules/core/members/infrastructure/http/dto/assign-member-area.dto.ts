import { createZodDto } from 'nestjs-zod';
import { assignMemberAreaSchema } from '@repo/shared';

export class AssignMemberAreaDto extends createZodDto(assignMemberAreaSchema) {}
