import type { FormFieldType } from '../schemas/form-field';

export type Form = {
    id: string;
    organizationId: string;
    code: string;
    name: string;
    description: string | null;
    active: boolean;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export type FormVersion = {
    id: string;
    formId: string;
    version: number;
    publishedAt: string | null;
    createdAt: string;
    fields: FormField[];
};

export type FormField = {
    id: string;
    formVersionId: string;
    parentId: string | null;
    key: string;
    type: FormFieldType;
    label: string;
    helpText: string | null;
    required: boolean;
    order: number;
    config: Record<string, unknown>;
    visibleWhen: Record<string, unknown> | null;
};

export type FormSubmission = {
    id: string;
    formVersionId: string;
    organizationId: string;
    submittedById: string | null;
    data: Record<string, unknown>;
    createdAt: string;
};
