import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { FormsService } from '../../application/forms.service';
import { CreateFormDto } from './dto/create-form.dto';
import { UpdateFormDto } from './dto/update-form.dto';
import { SetFormActiveDto } from './dto/set-form-active.dto';

@RequireActiveOrg()
@Controller('forms')
export class FormsController {
  constructor(private readonly formsService: FormsService) {}

  @Audited('Form')
  @MemberHasPermission({ permissions: { form: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateFormDto) {
    return this.formsService.create(session.session.activeOrganizationId!, dto);
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.formsService.findAll(session.session.activeOrganizationId!);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.formsService.findOne(id, session.session.activeOrganizationId!);
  }

  @Audited('Form')
  @MemberHasPermission({ permissions: { form: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateFormDto,
  ) {
    return this.formsService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Form')
  @MemberHasPermission({ permissions: { form: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.formsService.remove(id, session.session.activeOrganizationId!);
  }

  @Audited('Form')
  @MemberHasPermission({ permissions: { form: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetFormActiveDto,
  ) {
    return this.formsService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
  }

  @Audited('Form')
  @MemberHasPermission({ permissions: { form: ['manageFields'] } })
  @Post(':id/draft')
  startDraft(@Session() session: UserSession, @Param('id') id: string) {
    return this.formsService.startDraft(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Form')
  @MemberHasPermission({ permissions: { form: ['publish'] } })
  @Post(':id/publish')
  publish(@Session() session: UserSession, @Param('id') id: string) {
    return this.formsService.publish(id, session.session.activeOrganizationId!);
  }
}
