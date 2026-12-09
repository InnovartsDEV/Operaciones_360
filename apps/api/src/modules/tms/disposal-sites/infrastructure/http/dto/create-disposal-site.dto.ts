import { createZodDto } from 'nestjs-zod';
import { createDisposalSiteSchema } from '@repo/shared';

export class CreateDisposalSiteDto extends createZodDto(
  createDisposalSiteSchema,
) {}
