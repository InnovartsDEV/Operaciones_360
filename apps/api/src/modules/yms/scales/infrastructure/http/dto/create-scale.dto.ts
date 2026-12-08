import { createZodDto } from 'nestjs-zod';
import { createScaleSchema } from '@repo/shared';

export class CreateScaleDto extends createZodDto(createScaleSchema) {}
