import { createZodDto } from 'nestjs-zod';
import { assignClientTariffSchema } from '@repo/shared';

export class AssignClientTariffDto extends createZodDto(
  assignClientTariffSchema,
) {}
