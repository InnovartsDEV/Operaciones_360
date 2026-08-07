import { createZodDto } from 'nestjs-zod';
import { setTariffStatusSchema } from '@repo/shared';

export class SetTariffStatusDto extends createZodDto(setTariffStatusSchema) {}
