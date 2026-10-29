import { createZodDto } from 'nestjs-zod';
import { parameterListQuerySchema } from '@repo/shared';

export class ParameterListQueryDto extends createZodDto(
  parameterListQuerySchema,
) {}
