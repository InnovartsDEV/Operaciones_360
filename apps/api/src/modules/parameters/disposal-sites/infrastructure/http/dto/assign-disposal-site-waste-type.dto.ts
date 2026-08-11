import { createZodDto } from 'nestjs-zod';
import { assignDisposalSiteWasteTypeSchema } from '@repo/shared';

export class AssignDisposalSiteWasteTypeDto extends createZodDto(
  assignDisposalSiteWasteTypeSchema,
) {}
