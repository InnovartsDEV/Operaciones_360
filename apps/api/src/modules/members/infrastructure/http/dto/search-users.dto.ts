import { createZodDto } from 'nestjs-zod';
import { searchUsersSchema } from '@repo/shared';

export class SearchUsersDto extends createZodDto(searchUsersSchema) {}
