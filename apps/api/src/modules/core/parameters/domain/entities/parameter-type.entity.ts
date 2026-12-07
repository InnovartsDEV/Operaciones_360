import type { AttributeValueType, SelectOption } from '@repo/shared';

export interface ParameterTypeAttribute {
  id: string;
  parameterTypeId: string;
  name: string;
  label: string;
  type: AttributeValueType;
  required: boolean;
  displayOrder: number;
  options: SelectOption[] | null;
}

export interface ParameterType {
  id: string;
  code: string;
  name: string;
  description: string | null;
  organizationId: string | null;
  isSystem: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  attributeDefinitions: ParameterTypeAttribute[];
}
