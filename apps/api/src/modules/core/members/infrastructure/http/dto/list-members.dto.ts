import { createZodDto } from 'nestjs-zod';
import { listMembersSchema } from '@repo/shared';

export class ListMembersDto extends createZodDto(listMembersSchema) {}
