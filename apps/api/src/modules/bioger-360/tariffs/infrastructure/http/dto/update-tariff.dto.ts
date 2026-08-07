import { createZodDto } from 'nestjs-zod';
import { updateTariffSchema } from '@repo/shared';

export class UpdateTariffDto extends createZodDto(updateTariffSchema) {}
