import { createZodDto } from 'nestjs-zod';
import { disposalTripExportQuerySchema } from '@repo/shared';

export class DisposalTripExportQueryDto extends createZodDto(
  disposalTripExportQuerySchema,
) {}
