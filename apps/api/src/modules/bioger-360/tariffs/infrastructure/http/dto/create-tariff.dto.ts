import { createZodDto } from 'nestjs-zod';
import { createTariffSchema } from '@repo/shared';

export class CreateTariffDto extends createZodDto(createTariffSchema) {}
