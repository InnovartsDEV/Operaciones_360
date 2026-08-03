import type { AttributeValueType, SelectOption } from '../schemas/common';


export type ParameterTypeAttribute = {
    id: string;
    parameterTypeId: string;
    name: string;
    label: string;
    type: AttributeValueType;
    required: boolean;
    displayOrder: number;
    options: SelectOption[] | null;
};

export type ParameterType = {
    id: string;
    code: string;
    name: string;
    description: string | null;
    organizationId: string | null;
    isSystem: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
    attributeDefinitions: ParameterTypeAttribute[];
};

export type Parameter = {
    id: string;
    parameterTypeId: string;
    organizationId: string;
    code: string;
    name: string;
    description: string | null;
    active: boolean;
    attributes: Record<string, unknown>;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};
