import { createZodDto } from 'nestjs-zod';
import { setZoneActiveSchema } from '@repo/shared';

export class SetZoneActiveDto extends createZodDto(setZoneActiveSchema) {}
