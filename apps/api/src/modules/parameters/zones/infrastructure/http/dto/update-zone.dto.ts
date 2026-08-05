import { createZodDto } from 'nestjs-zod';
import { updateZoneSchema } from '@repo/shared';

export class UpdateZoneDto extends createZodDto(updateZoneSchema) {}
