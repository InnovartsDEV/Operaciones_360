import { createZodDto } from 'nestjs-zod';
import { disposalTripTicketQuerySchema } from '@repo/shared';

export class DisposalTripTicketQueryDto extends createZodDto(
  disposalTripTicketQuerySchema,
) {}
