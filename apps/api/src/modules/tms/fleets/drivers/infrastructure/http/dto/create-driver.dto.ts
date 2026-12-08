import { createZodDto } from 'nestjs-zod';
import { createDriverSchema } from '@repo/shared';

export class CreateDriverDto extends createZodDto(createDriverSchema) {}
