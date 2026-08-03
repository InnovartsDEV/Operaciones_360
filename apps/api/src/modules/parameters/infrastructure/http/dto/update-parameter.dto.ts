import { createZodDto } from 'nestjs-zod';
import { updateParameterSchema } from '@repo/shared';

export class UpdateParameterDto extends createZodDto(updateParameterSchema) {}
