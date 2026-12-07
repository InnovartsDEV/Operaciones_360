import { createZodDto } from 'nestjs-zod';
import {
  listTemplateEngineTemplatesSchema,
  updateTemplateEngineSettingsSchema,
} from '@repo/shared';

export class UpdateTemplateEngineSettingsDto extends createZodDto(
  updateTemplateEngineSettingsSchema,
) {}

export class ListTemplateEngineTemplatesDto extends createZodDto(
  listTemplateEngineTemplatesSchema,
) {}
