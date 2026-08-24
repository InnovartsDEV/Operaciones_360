import { Module } from '@nestjs/common';
import { FormsController } from './infrastructure/http/forms.controller';
import { FormFieldsController } from './infrastructure/http/form-fields.controller';
import { FormSubmissionsController } from './infrastructure/http/form-submissions.controller';
import { PrismaFormRepository } from './infrastructure/persistence/prisma-form.repository';
import { PrismaFormSubmissionRepository } from './infrastructure/persistence/prisma-form-submission.repository';
import { FormsService } from './application/forms.service';
import { FormSubmissionsService } from './application/form-submissions.service';
import { FORM_REPOSITORY } from './domain/ports/form.repository.port';
import { FORM_SUBMISSION_REPOSITORY } from './domain/ports/form-submission.repository.port';

@Module({
  controllers: [
    FormsController,
    FormFieldsController,
    FormSubmissionsController,
  ],
  providers: [
    FormsService,
    FormSubmissionsService,
    { provide: FORM_REPOSITORY, useClass: PrismaFormRepository },
    {
      provide: FORM_SUBMISSION_REPOSITORY,
      useClass: PrismaFormSubmissionRepository,
    },
  ],
  exports: [FORM_REPOSITORY, FormsService],
})
export class FormsModule {}
