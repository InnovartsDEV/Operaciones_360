import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../platform/prisma/prisma.service';
import type { FormSubmission } from '../../domain/entities/form.entity';
import type {
  CreateFormSubmissionInput,
  FormSubmissionRepositoryPort,
} from '../../domain/ports/form-submission.repository.port';

function toFormSubmission(row: {
  id: string;
  formVersionId: string;
  organizationId: string;
  submittedById: string | null;
  data: unknown;
  createdAt: Date;
}): FormSubmission {
  return { ...row, data: (row.data ?? {}) as Record<string, unknown> };
}

@Injectable()
export class PrismaFormSubmissionRepository implements FormSubmissionRepositoryPort {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateFormSubmissionInput): Promise<FormSubmission> {
    const row = await this.prisma.formSubmission.create({
      data: {
        formVersionId: input.formVersionId,
        organizationId: input.organizationId,
        submittedById: input.submittedById,
        data: input.data as object,
      },
    });
    return toFormSubmission(row);
  }

  async findByForm(
    formId: string,
    organizationId: string,
  ): Promise<FormSubmission[]> {
    const rows = await this.prisma.formSubmission.findMany({
      where: { organizationId, formVersion: { formId } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toFormSubmission);
  }

  async findById(id: string): Promise<FormSubmission | null> {
    const row = await this.prisma.formSubmission.findUnique({ where: { id } });
    return row ? toFormSubmission(row) : null;
  }
}
