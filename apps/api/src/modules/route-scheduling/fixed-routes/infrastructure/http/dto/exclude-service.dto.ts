import { createZodDto } from 'nestjs-zod';
import { excludeServiceSchema } from '@repo/shared';

export class ExcludeServiceDto extends createZodDto(excludeServiceSchema) {}
