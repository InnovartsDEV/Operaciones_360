import { createZodDto } from 'nestjs-zod';
import { setScaleActiveSchema } from '@repo/shared';

export class SetScaleActiveDto extends createZodDto(setScaleActiveSchema) {}
