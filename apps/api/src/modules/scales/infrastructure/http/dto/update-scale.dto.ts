import { createZodDto } from 'nestjs-zod';
import { updateScaleSchema } from '@repo/shared';

export class UpdateScaleDto extends createZodDto(updateScaleSchema) {}
