import type { FormFieldType } from '@repo/shared';

export interface Form {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FormVersion {
  id: string;
  formId: string;
  version: number;
  publishedAt: Date | null;
  createdAt: Date;
  fields: FormField[];
}

export interface FormField {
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
}

export interface FormSubmission {
  id: string;
  formVersionId: string;
  organizationId: string;
  submittedById: string | null;
  data: Record<string, unknown>;
  createdAt: Date;
}
