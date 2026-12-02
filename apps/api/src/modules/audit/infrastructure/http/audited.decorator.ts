import { SetMetadata, applyDecorators } from '@nestjs/common';

export const AUDITED_ENTITY_TYPE = 'audited_entity_type';
export const AUDITED_MODEL = 'audited_model';
export const AUDITED_ORGANIZATION_PARAM = 'audited_organization_param';

export type AuditedOptions = {
  model?: string | null;
  organizationParam?: string;
};

export const Audited = (entityType: string, options: AuditedOptions = {}) =>
  applyDecorators(
    SetMetadata(AUDITED_ENTITY_TYPE, entityType),
    SetMetadata(AUDITED_MODEL, options.model),
    SetMetadata(AUDITED_ORGANIZATION_PARAM, options.organizationParam),
  );
