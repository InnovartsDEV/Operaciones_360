import { createZodDto } from 'nestjs-zod';
import { disposalTripByPlateQuerySchema } from '@repo/shared';

export class DisposalTripByPlateQueryDto extends createZodDto(
  disposalTripByPlateQuerySchema,
) {}
