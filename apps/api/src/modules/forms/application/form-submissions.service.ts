import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { buildAnswerSchema, type SubmitForm } from '@repo/shared';
import {
  FORM_REPOSITORY,
  type FormRepositoryPort,
} from '../domain/ports/form.repository.port';
import {
  FORM_SUBMISSION_REPOSITORY,
  type FormSubmissionRepositoryPort,
} from '../domain/ports/form-submission.repository.port';

@Injectable()
export class FormSubmissionsService {
  constructor(
    @Inject(FORM_REPOSITORY)
    private readonly formRepository: FormRepositoryPort,
    @Inject(FORM_SUBMISSION_REPOSITORY)
    private readonly submissionRepository: FormSubmissionRepositoryPort,
  ) {}

  private async findOwnedForm(formId: string, organizationId: string) {
    const form = await this.formRepository.findById(formId);
    if (!form || form.organizationId !== organizationId) {
      throw new NotFoundException('Form not found');
    }
    return form;
  }

  async submit(
    formId: string,
    organizationId: string,
    submittedById: string | null,
    dto: SubmitForm,
  ) {
    const form = await this.findOwnedForm(formId, organizationId);
    if (!form.active) {
      throw new BadRequestException('This form is not accepting responses');
    }

    const version = await this.formRepository.findPublishedVersion(formId);
    if (!version) {
      throw new BadRequestException('This form has not been published yet');
    }

    const answerSchema = buildAnswerSchema(version.fields);
    const result = answerSchema.safeParse(dto.data);
    if (!result.success) {
      throw new BadRequestException({
        message: 'Invalid form answers',
        issues: result.error.issues,
      });
    }

    return this.submissionRepository.create({
      formVersionId: version.id,
      organizationId,
      submittedById,
      data: result.data,
    });
  }

  async findAll(formId: string, organizationId: string) {
    await this.findOwnedForm(formId, organizationId);
    return this.submissionRepository.findByForm(formId, organizationId);
  }

  async findOne(formId: string, organizationId: string, submissionId: string) {
    await this.findOwnedForm(formId, organizationId);
    const submission = await this.submissionRepository.findById(submissionId);
    if (!submission || submission.organizationId !== organizationId) {
      throw new NotFoundException('Submission not found');
    }
    return submission;
  }
}
