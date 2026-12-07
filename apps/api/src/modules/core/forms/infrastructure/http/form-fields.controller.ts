import { Body, Controller, Delete, Param, Patch, Post } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { FormsService } from '../../application/forms.service';
import { CreateFormFieldDto } from './dto/create-form-field.dto';
import { UpdateFormFieldDto } from './dto/update-form-field.dto';
import { ReorderFormFieldsDto } from './dto/reorder-form-fields.dto';

@RequireActiveOrg()
@Controller('forms/:formId/versions/:versionId/fields')
export class FormFieldsController {
  constructor(private readonly formsService: FormsService) {}

  @Audited('Form')
  @MemberHasPermission({ permissions: { form: ['manageFields'] } })
  @Post()
  addField(
    @Session() session: UserSession,
    @Param('formId') formId: string,
    @Param('versionId') versionId: string,
    @Body() dto: CreateFormFieldDto,
  ) {
    return this.formsService.addField(
      formId,
      session.session.activeOrganizationId!,
      versionId,
      dto,
    );
  }

  @Audited('Form')
  @MemberHasPermission({ permissions: { form: ['manageFields'] } })
  @Patch('reorder')
  reorder(
    @Session() session: UserSession,
    @Param('formId') formId: string,
    @Param('versionId') versionId: string,
    @Body() dto: ReorderFormFieldsDto,
  ) {
    return this.formsService.reorderFields(
      formId,
      session.session.activeOrganizationId!,
      versionId,
      dto,
    );
  }

  @Audited('Form')
  @MemberHasPermission({ permissions: { form: ['manageFields'] } })
  @Patch(':fieldId')
  updateField(
    @Session() session: UserSession,
    @Param('formId') formId: string,
    @Param('versionId') versionId: string,
    @Param('fieldId') fieldId: string,
    @Body() dto: UpdateFormFieldDto,
  ) {
    return this.formsService.updateField(
      formId,
      session.session.activeOrganizationId!,
      versionId,
      fieldId,
      dto,
    );
  }

  @Audited('Form')
  @MemberHasPermission({ permissions: { form: ['manageFields'] } })
  @Delete(':fieldId')
  removeField(
    @Session() session: UserSession,
    @Param('formId') formId: string,
    @Param('versionId') versionId: string,
    @Param('fieldId') fieldId: string,
  ) {
    return this.formsService.removeField(
      formId,
      session.session.activeOrganizationId!,
      versionId,
      fieldId,
    );
  }
}
