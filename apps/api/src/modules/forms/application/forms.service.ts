import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateForm,
  CreateFormField,
  ReorderFormFields,
  UpdateForm,
  UpdateFormField,
} from '@repo/shared';
import {
  FORM_REPOSITORY,
  type FormRepositoryPort,
} from '../domain/ports/form.repository.port';
import type { FormVersion } from '../domain/entities/form.entity';

@Injectable()
export class FormsService {
  constructor(
    @Inject(FORM_REPOSITORY)
    private readonly formRepository: FormRepositoryPort,
  ) {}

  async create(organizationId: string, dto: CreateForm) {
    const existing = await this.formRepository.findByCode(
      organizationId,
      dto.code,
    );
    if (existing) {
      throw new ConflictException(
        `Ya existe un formulario con el código "${dto.code}".`,
      );
    }
    return this.formRepository.create(organizationId, dto);
  }

  findAll(organizationId: string) {
    return this.formRepository.findAll(organizationId);
  }

  private async findOwned(id: string, organizationId: string) {
    const form = await this.formRepository.findById(id);
    if (!form || form.organizationId !== organizationId) {
      throw new NotFoundException('Form not found');
    }
    return form;
  }

  async findOne(id: string, organizationId: string) {
    const form = await this.findOwned(id, organizationId);
    const [editingVersion, publishedVersion] = await Promise.all([
      this.formRepository.findLatestVersion(id),
      this.formRepository.findPublishedVersion(id),
    ]);
    return {
      ...form,
      editingVersion,
      publishedVersion,
      isLatestPublished: !!editingVersion?.publishedAt,
      hasPublishedVersion: !!publishedVersion,
    };
  }

  async update(id: string, organizationId: string, dto: UpdateForm) {
    await this.findOwned(id, organizationId);
    return this.formRepository.update(id, dto);
  }

  async remove(id: string, organizationId: string) {
    await this.findOwned(id, organizationId);
    return this.formRepository.remove(id);
  }

  async setActive(id: string, organizationId: string, active: boolean) {
    await this.findOwned(id, organizationId);
    return this.formRepository.setActive(id, active);
  }

  /** Returns the version currently open for editing, cloning a fresh draft from the published one if needed. */
  async startDraft(id: string, organizationId: string): Promise<FormVersion> {
    await this.findOwned(id, organizationId);
    const latest = await this.formRepository.findLatestVersion(id);
    if (!latest) throw new NotFoundException('Form has no version');
    if (!latest.publishedAt) return latest;
    return this.formRepository.createVersion(id, latest.version + 1, latest.id);
  }

  async publish(id: string, organizationId: string): Promise<FormVersion> {
    await this.findOwned(id, organizationId);
    const latest = await this.formRepository.findLatestVersion(id);
    if (!latest) throw new NotFoundException('Form has no version');
    if (latest.publishedAt) {
      throw new BadRequestException('No pending changes to publish');
    }
    if (latest.fields.length === 0) {
      throw new BadRequestException('Cannot publish a form with no fields');
    }
    return this.formRepository.publishVersion(latest.id);
  }

  private async findMutableVersion(
    formId: string,
    organizationId: string,
    formVersionId: string,
  ) {
    await this.findOwned(formId, organizationId);
    const version = await this.formRepository.findVersionById(formVersionId);
    if (!version || version.formId !== formId) {
      throw new NotFoundException('Form version not found');
    }
    if (version.publishedAt) {
      throw new BadRequestException(
        'This version is published; start a draft before editing fields',
      );
    }
    return version;
  }

  async addField(
    formId: string,
    organizationId: string,
    formVersionId: string,
    dto: CreateFormField,
  ) {
    await this.findMutableVersion(formId, organizationId, formVersionId);
    const maxOrder = await this.formRepository.maxFieldOrder(formVersionId);
    return this.formRepository.addField(formVersionId, dto, maxOrder + 1000);
  }

  async updateField(
    formId: string,
    organizationId: string,
    formVersionId: string,
    fieldId: string,
    dto: UpdateFormField,
  ) {
    await this.findMutableVersion(formId, organizationId, formVersionId);
    const field = await this.formRepository.findFieldById(fieldId);
    if (!field || field.formVersionId !== formVersionId) {
      throw new NotFoundException('Field not found');
    }
    return this.formRepository.updateField(fieldId, dto);
  }

  async removeField(
    formId: string,
    organizationId: string,
    formVersionId: string,
    fieldId: string,
  ) {
    await this.findMutableVersion(formId, organizationId, formVersionId);
    const field = await this.formRepository.findFieldById(fieldId);
    if (!field || field.formVersionId !== formVersionId) {
      throw new NotFoundException('Field not found');
    }
    await this.formRepository.removeField(fieldId);
  }

  async reorderFields(
    formId: string,
    organizationId: string,
    formVersionId: string,
    dto: ReorderFormFields,
  ) {
    const version = await this.findMutableVersion(
      formId,
      organizationId,
      formVersionId,
    );
    const existingIds = new Set(version.fields.map((field) => field.id));
    const incomingIds = new Set(dto.fieldIds);
    if (
      existingIds.size !== incomingIds.size ||
      [...existingIds].some((id) => !incomingIds.has(id))
    ) {
      throw new BadRequestException(
        'fieldIds must match exactly the fields in this version',
      );
    }
    return this.formRepository.reorderFields(formVersionId, dto.fieldIds);
  }
}
