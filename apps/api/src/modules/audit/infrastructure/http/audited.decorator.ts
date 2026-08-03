import { SetMetadata } from '@nestjs/common';

export const AUDITED_ENTITY_TYPE = 'audited_entity_type';

export const Audited = (entityType: string) =>
  SetMetadata(AUDITED_ENTITY_TYPE, entityType);
