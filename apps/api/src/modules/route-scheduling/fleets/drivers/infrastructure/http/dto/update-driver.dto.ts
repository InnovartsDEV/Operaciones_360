import { createZodDto } from 'nestjs-zod';
import { updateDriverSchema } from '@repo/shared';

export class UpdateDriverDto extends createZodDto(updateDriverSchema) {}
