import { createZodDto } from 'nestjs-zod';
import {
  clientRecurringDeliveryActionSchema,
  createClientDeliverySchema,
  createClientRecurringDeliverySchema,
} from '@repo/shared';

export class CreateClientDeliveryDto extends createZodDto(
  createClientDeliverySchema,
) {}
export class CreateClientRecurringDeliveryDto extends createZodDto(
  createClientRecurringDeliverySchema,
) {}
export class ClientRecurringDeliveryActionDto extends createZodDto(
  clientRecurringDeliveryActionSchema,
) {}
