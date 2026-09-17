import { createZodDto } from 'nestjs-zod';
import { listEmailLogsSchema } from '@repo/shared';

export class ListEmailLogsDto extends createZodDto(listEmailLogsSchema) {}
