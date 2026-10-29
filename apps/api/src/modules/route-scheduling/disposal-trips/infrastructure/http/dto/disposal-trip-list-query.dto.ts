import { createZodDto } from 'nestjs-zod';
import { disposalTripListQuerySchema } from '@repo/shared';

export class DisposalTripListQueryDto extends createZodDto(
  disposalTripListQuerySchema,
) {}
