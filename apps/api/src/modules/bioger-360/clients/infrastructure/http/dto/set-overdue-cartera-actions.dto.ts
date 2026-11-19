import { createZodDto } from 'nestjs-zod';
import { overdueCarteraActionsSchema } from '@repo/shared';

export class SetOverdueCarteraActionsDto extends createZodDto(
  overdueCarteraActionsSchema,
) {}
