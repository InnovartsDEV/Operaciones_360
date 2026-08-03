import { createZodDto } from 'nestjs-zod';
import { createZoneSchema } from '@repo/shared';

export class CreateZoneDto extends createZodDto(createZoneSchema) {}
