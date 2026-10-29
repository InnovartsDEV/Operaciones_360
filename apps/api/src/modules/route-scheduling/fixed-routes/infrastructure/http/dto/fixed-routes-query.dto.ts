import { createZodDto } from 'nestjs-zod';
import { fixedRoutesQuerySchema } from '@repo/shared';

export class FixedRoutesQueryDto extends createZodDto(fixedRoutesQuerySchema) {}
