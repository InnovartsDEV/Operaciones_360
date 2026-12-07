import { createZodDto } from 'nestjs-zod';
import { updateAreaSchema } from '@repo/shared';

export class UpdateAreaDto extends createZodDto(updateAreaSchema) {}
