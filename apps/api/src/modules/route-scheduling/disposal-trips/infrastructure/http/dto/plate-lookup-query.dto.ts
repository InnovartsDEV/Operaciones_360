import { plateLookupQuerySchema } from '@repo/shared';
import { createZodDto } from 'nestjs-zod';

export class PlateLookupQueryDto extends createZodDto(plateLookupQuerySchema) {}
