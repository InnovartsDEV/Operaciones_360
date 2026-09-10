import type {
  CreateForm,
  CreateFormField,
  UpdateForm,
  UpdateFormField,
} from '@repo/shared';
import type { Form, FormField, FormVersion } from '../entities/form.entity';

export const FORM_REPOSITORY = Symbol('FORM_REPOSITORY');

export interface FormRepositoryPort {
  create(organizationId: string, dto: CreateForm): Promise<Form>;
  findAll(organizationId: string): Promise<Form[]>;
  findById(id: string): Promise<Form | null>;
  findByCode(organizationId: string, code: string): Promise<Form | null>;
  update(id: string, dto: UpdateForm): Promise<Form>;
  remove(id: string): Promise<Form>;
  setActive(id: string, active: boolean): Promise<Form>;

  findLatestVersion(formId: string): Promise<FormVersion | null>;
  findPublishedVersion(formId: string): Promise<FormVersion | null>;
  findVersionById(id: string): Promise<FormVersion | null>;
  publishVersion(id: string): Promise<FormVersion>;

  /** Creates a new version, optionally cloning an existing version's fields into it. */
  createVersion(
    formId: string,
    version: number,
    cloneFromVersionId?: string,
  ): Promise<FormVersion>;

  addField(
    formVersionId: string,
    dto: CreateFormField,
    order: number,
  ): Promise<FormField>;
  updateField(id: string, dto: UpdateFormField): Promise<FormField>;
  removeField(id: string): Promise<void>;
  reorderFields(
    formVersionId: string,
    fieldIds: string[],
  ): Promise<FormField[]>;
  findFieldById(id: string): Promise<FormField | null>;
  maxFieldOrder(formVersionId: string): Promise<number>;
}
