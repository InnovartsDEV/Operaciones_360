import { createZodDto } from 'nestjs-zod';
import { listUsersSchema } from '@repo/shared';

export class ListUsersDto extends createZodDto(listUsersSchema) {}
