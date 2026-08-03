import { createZodDto } from 'nestjs-zod';
import { setDisposalSiteActiveSchema } from '@repo/shared';

export class SetDisposalSiteActiveDto extends createZodDto(
  setDisposalSiteActiveSchema,
) {}
