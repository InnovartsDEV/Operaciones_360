import type { FormSubmission } from '../entities/form.entity';

export const FORM_SUBMISSION_REPOSITORY = Symbol('FORM_SUBMISSION_REPOSITORY');

export interface CreateFormSubmissionInput {
  formVersionId: string;
  organizationId: string;
  submittedById: string | null;
  data: Record<string, unknown>;
}

export interface FormSubmissionRepositoryPort {
  create(input: CreateFormSubmissionInput): Promise<FormSubmission>;
  findByForm(formId: string, organizationId: string): Promise<FormSubmission[]>;
  findById(id: string): Promise<FormSubmission | null>;
}
