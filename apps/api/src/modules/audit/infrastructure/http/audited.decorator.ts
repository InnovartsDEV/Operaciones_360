import { SetMetadata, applyDecorators } from '@nestjs/common';

export const AUDITED_ENTITY_TYPE = 'audited_entity_type';
export const AUDITED_MODEL = 'audited_model';

export type AuditedOptions = {
  model?: string | null;
};

export const Audited = (entityType: string, options: AuditedOptions = {}) =>
  applyDecorators(
    SetMetadata(AUDITED_ENTITY_TYPE, entityType),
    SetMetadata(AUDITED_MODEL, options.model),
  );
