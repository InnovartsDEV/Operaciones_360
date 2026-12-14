import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { createZodDto } from 'nestjs-zod';
import { RequireActiveOrg, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import {
  createWorkflowDraftSchema,
  saveWorkflowDraftSchema,
} from '@repo/shared';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';
import {
  WorkflowEditor,
  type WorkflowActor,
} from '../../application/workflow-editor.service';

class CreateWorkflowDraftDto extends createZodDto(createWorkflowDraftSchema) {}
class SaveWorkflowDraftDto extends createZodDto(saveWorkflowDraftSchema) {}

const actorOf = (session: UserSession): WorkflowActor => ({
  userId: session.user.id,
  globalRole: (session.user as { role?: string | null }).role,
});

@RequireActiveOrg()
@RequiresModule('ORDERS')
@Controller('workflows')
export class WorkflowsController {
  constructor(private readonly editor: WorkflowEditor) {}

  private canRead(session: UserSession) {
    return this.editor.assertCan(
      session.session.activeOrganizationId!,
      actorOf(session),
      'read',
    );
  }

  @Get()
  async list(@Session() session: UserSession) {
    await this.canRead(session);
    return this.editor.list(session.session.activeOrganizationId!);
  }

  @Get('catalog')
  async catalog(@Session() session: UserSession) {
    await this.canRead(session);
    return this.editor.catalog(
      await this.editor.roles(session.session.activeOrganizationId!),
    );
  }

  @Get('versions/:versionId')
  async detail(
    @Session() session: UserSession,
    @Param('versionId') id: string,
  ) {
    await this.canRead(session);
    return this.editor.detail(session.session.activeOrganizationId!, id);
  }

  @Post('versions/:versionId/validate')
  @HttpCode(200)
  async validate(
    @Session() session: UserSession,
    @Param('versionId') id: string,
  ) {
    await this.canRead(session);
    return this.editor.validate(session.session.activeOrganizationId!, id);
  }

  @Audited('Workflow')
  @Post(':workflowId/draft')
  createDraft(
    @Session() session: UserSession,
    @Param('workflowId') workflowId: string,
    @Body() dto: CreateWorkflowDraftDto,
  ) {
    return this.editor.createDraft(
      session.session.activeOrganizationId!,
      workflowId,
      dto,
      actorOf(session),
    );
  }

  @Audited('Workflow')
  @Put('versions/:versionId')
  save(
    @Session() session: UserSession,
    @Param('versionId') id: string,
    @Body() dto: SaveWorkflowDraftDto,
  ) {
    return this.editor.saveDraft(
      session.session.activeOrganizationId!,
      id,
      dto,
      actorOf(session),
    );
  }

  @Audited('Workflow')
  @Delete('versions/:versionId')
  discard(@Session() session: UserSession, @Param('versionId') id: string) {
    return this.editor.discardDraft(
      session.session.activeOrganizationId!,
      id,
      actorOf(session),
    );
  }

  @Audited('Workflow')
  @Post('versions/:versionId/publish')
  @HttpCode(200)
  publish(@Session() session: UserSession, @Param('versionId') id: string) {
    return this.editor.publish(
      session.session.activeOrganizationId!,
      id,
      actorOf(session),
    );
  }
}
