import { createZodDto } from 'nestjs-zod';
import {
  createGeneratorSchema,
  setGeneratorActiveSchema,
  updateGeneratorSchema,
} from '@repo/shared';

export class CreateGeneratorDto extends createZodDto(createGeneratorSchema) {}
export class UpdateGeneratorDto extends createZodDto(updateGeneratorSchema) {}
export class SetGeneratorActiveDto extends createZodDto(
  setGeneratorActiveSchema,
) {}
