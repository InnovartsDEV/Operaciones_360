import { createZodDto } from 'nestjs-zod';
import { createParameterSchema } from '@repo/shared';

export class CreateParameterDto extends createZodDto(createParameterSchema) {}
