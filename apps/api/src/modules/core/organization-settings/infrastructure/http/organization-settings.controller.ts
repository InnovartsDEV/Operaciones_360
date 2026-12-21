import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Put,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { Request, Response } from 'express';
import {
  ORGANIZATION_SETTING_UPDATE_ACTIONS,
  parseOrganizationSettingSectionParam,
  type OrganizationSettingSection,
} from '@repo/shared';
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { SkipApiResponse } from '../../../../../common/decorators/skip-api-response.decorator';
import { contentDisposition } from '../../../../../common/http/content-disposition';
import { PermissionsService } from '../../../permissions/application/permissions.service';
import { OrganizationSettingsService } from '../../application/organization-settings.service';

function parseSection(section: string) {
  const parsed = parseOrganizationSettingSectionParam(section);
  if (!parsed) {
    throw new BadRequestException('La sección de ajustes no es válida.');
  }
  return parsed;
}

@RequireActiveOrg()
@Controller('organization/settings')
export class OrganizationSettingsController {
  constructor(
    private readonly organizationSettings: OrganizationSettingsService,
    private readonly permissions: PermissionsService,
  ) {}

  @Get('ticket-format')
  getTicketNumberFormat(@Session() session: UserSession) {
    return this.organizationSettings.getTicketNumberFormat(
      session.session.activeOrganizationId!,
    );
  }

  @MemberHasPermission({ permissions: { organizationSettings: ['read'] } })
  @Get('sequences/counters')
  sequenceCounters(@Session() session: UserSession) {
    return this.organizationSettings.sequenceCounters(
      session.session.activeOrganizationId!,
    );
  }

  @SkipApiResponse()
  @Post('ticket/preview')
  async previewTicket(
    @Session() session: UserSession,
    @Req() req: Request,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.assertCanUpdate(req, 'TICKET');
    const pdf = await this.organizationSettings.previewTicket(
      session.session.activeOrganizationId!,
      body,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': contentDisposition(
        'inline',
        'tiquete-ejemplo.pdf',
      ),
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(pdf);
  }

  @MemberHasPermission({ permissions: { organizationSettings: ['read'] } })
  @Get(':section')
  get(@Session() session: UserSession, @Param('section') section: string) {
    return this.organizationSettings.get(
      session.session.activeOrganizationId!,
      parseSection(section),
    );
  }

  @Audited('OrganizationSetting')
  @Put(':section')
  async update(
    @Session() session: UserSession,
    @Req() req: Request,
    @Param('section') section: string,
    @Body() body: unknown,
  ) {
    const parsedSection = parseSection(section);
    await this.assertCanUpdate(req, parsedSection);
    return this.organizationSettings.update(
      session.session.activeOrganizationId!,
      parsedSection,
      body,
    );
  }

  private async assertCanUpdate(
    req: Request,
    section: OrganizationSettingSection,
  ): Promise<void> {
    const action = ORGANIZATION_SETTING_UPDATE_ACTIONS[section];
    const allowed = await this.permissions.check(req.headers as HeadersInit, {
      resource: 'organizationSettings',
      action,
    });
    if (!allowed) {
      throw new ForbiddenException(
        'No tienes permiso para actualizar esta sección de los ajustes.',
      );
    }
  }
}
