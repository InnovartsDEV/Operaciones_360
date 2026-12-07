import { Injectable } from '@nestjs/common';
import type {
  CreateForm,
  CreateFormField,
  UpdateForm,
  UpdateFormField,
} from '@repo/shared';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import type {
  Form,
  FormField,
  FormVersion,
} from '../../domain/entities/form.entity';
import type { FormRepositoryPort } from '../../domain/ports/form.repository.port';

const ORDER_STEP = 1000;

function toFormField(row: {
  id: string;
  formVersionId: string;
  parentId: string | null;
  key: string;
  type: string;
  label: string;
  helpText: string | null;
  required: boolean;
  order: number;
  config: unknown;
  visibleWhen: unknown;
}): FormField {
  return {
    ...row,
    type: row.type as FormField['type'],
    config: (row.config ?? {}) as Record<string, unknown>,
    visibleWhen: row.visibleWhen as Record<string, unknown> | null,
  };
}

function toFormVersion(row: {
  id: string;
  formId: string;
  version: number;
  publishedAt: Date | null;
  createdAt: Date;
  fields: Parameters<typeof toFormField>[0][];
}): FormVersion {
  return {
    ...row,
    fields: row.fields.map(toFormField).sort((a, b) => a.order - b.order),
  };
}

@Injectable()
export class PrismaFormRepository implements FormRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async create(organizationId: string, dto: CreateForm): Promise<Form> {
    const form = await this.prisma.form.create({
      data: {
        organizationId,
        code: dto.code,
        name: dto.name,
        description: dto.description,
      },
    });
    await this.prisma.formVersion.create({
      data: { formId: form.id, version: 1 },
    });
    return form;
  }

  findAll(organizationId: string): Promise<Form[]> {
    return this.prisma.form.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  findById(id: string): Promise<Form | null> {
    return this.prisma.form.findUnique({ where: { id, deletedAt: null } });
  }

  findByCode(organizationId: string, code: string): Promise<Form | null> {
    return this.prisma.form.findFirst({
      where: { organizationId, code, deletedAt: null },
    });
  }

  update(id: string, dto: UpdateForm): Promise<Form> {
    return this.prisma.form.update({
      where: { id },
      data: { name: dto.name, description: dto.description },
    });
  }

  remove(id: string): Promise<Form> {
    return this.prisma.form.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  setActive(id: string, active: boolean): Promise<Form> {
    return this.prisma.form.update({ where: { id }, data: { active } });
  }

  async findLatestVersion(formId: string): Promise<FormVersion | null> {
    const row = await this.prisma.formVersion.findFirst({
      where: { formId },
      orderBy: { version: 'desc' },
      include: { fields: true },
    });
    return row ? toFormVersion(row) : null;
  }

  async findPublishedVersion(formId: string): Promise<FormVersion | null> {
    const row = await this.prisma.formVersion.findFirst({
      where: { formId, publishedAt: { not: null } },
      orderBy: { version: 'desc' },
      include: { fields: true },
    });
    return row ? toFormVersion(row) : null;
  }

  async findVersionById(id: string): Promise<FormVersion | null> {
    const row = await this.prisma.formVersion.findUnique({
      where: { id },
      include: { fields: true },
    });
    return row ? toFormVersion(row) : null;
  }

  async publishVersion(id: string): Promise<FormVersion> {
    const row = await this.prisma.formVersion.update({
      where: { id },
      data: { publishedAt: new Date() },
      include: { fields: true },
    });
    return toFormVersion(row);
  }

  async createVersion(
    formId: string,
    version: number,
    cloneFromVersionId?: string,
  ): Promise<FormVersion> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.formVersion.create({
        data: { formId, version },
      });

      if (cloneFromVersionId) {
        const sourceFields = await tx.formField.findMany({
          where: { formVersionId: cloneFromVersionId },
          orderBy: { order: 'asc' },
        });

        if (sourceFields.length > 0) {
          await tx.formField.createMany({
            data: sourceFields.map((field) => ({
              formVersionId: created.id,
              parentId: field.parentId,
              key: field.key,
              type: field.type,
              label: field.label,
              helpText: field.helpText,
              required: field.required,
              order: field.order,
              config: field.config as object,
              visibleWhen: field.visibleWhen as object | undefined,
            })),
          });
        }
      }

      const fields = await tx.formField.findMany({
        where: { formVersionId: created.id },
      });
      return toFormVersion({ ...created, fields });
    });
  }

  async addField(
    formVersionId: string,
    dto: CreateFormField,
    order: number,
  ): Promise<FormField> {
    const row = await this.prisma.formField.create({
      data: {
        formVersionId,
        key: dto.key,
        type: dto.type,
        label: dto.label,
        helpText: dto.helpText ?? null,
        required: dto.required,
        order,
        config: dto.config as object,
      },
    });
    return toFormField(row);
  }

  async updateField(id: string, dto: UpdateFormField): Promise<FormField> {
    const row = await this.prisma.formField.update({
      where: { id },
      data: {
        key: dto.key,
        type: dto.type,
        label: dto.label,
        helpText: dto.helpText ?? null,
        required: dto.required,
        config: dto.config as object,
      },
    });
    return toFormField(row);
  }

  async removeField(id: string): Promise<void> {
    await this.prisma.formField.delete({ where: { id } });
  }

  async reorderFields(
    formVersionId: string,
    fieldIds: string[],
  ): Promise<FormField[]> {
    await this.prisma.$transaction(
      fieldIds.map((id, index) =>
        this.prisma.formField.update({
          where: { id },
          data: { order: (index + 1) * ORDER_STEP },
        }),
      ),
    );
    const rows = await this.prisma.formField.findMany({
      where: { formVersionId },
      orderBy: { order: 'asc' },
    });
    return rows.map(toFormField);
  }

  async findFieldById(id: string): Promise<FormField | null> {
    const row = await this.prisma.formField.findUnique({ where: { id } });
    return row ? toFormField(row) : null;
  }

  async maxFieldOrder(formVersionId: string): Promise<number> {
    const row = await this.prisma.formField.findFirst({
      where: { formVersionId },
      orderBy: { order: 'desc' },
      select: { order: true },
    });
    return row?.order ?? 0;
  }
}
