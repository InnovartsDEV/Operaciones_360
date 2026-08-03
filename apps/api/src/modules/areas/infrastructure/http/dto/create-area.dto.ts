import { createZodDto } from 'nestjs-zod';
import { createAreaSchema } from '@repo/shared';

export class CreateAreaDto extends createZodDto(createAreaSchema) {}
