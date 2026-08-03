import { createZodDto } from 'nestjs-zod';
import { updateDisposalSiteSchema } from '@repo/shared';

export class UpdateDisposalSiteDto extends createZodDto(
  updateDisposalSiteSchema,
) {}
