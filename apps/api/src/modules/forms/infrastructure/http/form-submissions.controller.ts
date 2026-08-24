import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { FormSubmissionsService } from '../../application/form-submissions.service';
import { SubmitFormDto } from './dto/submit-form.dto';

@RequireActiveOrg()
@Controller('forms/:formId/submissions')
export class FormSubmissionsController {
  constructor(
    private readonly formSubmissionsService: FormSubmissionsService,
  ) {}

  @MemberHasPermission({ permissions: { formSubmission: ['create'] } })
  @Post()
  submit(
    @Session() session: UserSession,
    @Param('formId') formId: string,
    @Body() dto: SubmitFormDto,
  ) {
    return this.formSubmissionsService.submit(
      formId,
      session.session.activeOrganizationId!,
      session.user.id,
      dto,
    );
  }

  @MemberHasPermission({ permissions: { formSubmission: ['read'] } })
  @Get()
  findAll(@Session() session: UserSession, @Param('formId') formId: string) {
    return this.formSubmissionsService.findAll(
      formId,
      session.session.activeOrganizationId!,
    );
  }

  @MemberHasPermission({ permissions: { formSubmission: ['read'] } })
  @Get(':submissionId')
  findOne(
    @Session() session: UserSession,
    @Param('formId') formId: string,
    @Param('submissionId') submissionId: string,
  ) {
    return this.formSubmissionsService.findOne(
      formId,
      session.session.activeOrganizationId!,
      submissionId,
    );
  }
}
