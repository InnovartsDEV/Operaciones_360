import { Controller, Get, Param, Query } from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { createZodDto } from 'nestjs-zod';
import { clientWeighingReportQuerySchema } from '@repo/shared';
import { ClientPortalReportsService } from '../../application/client-portal-reports.service';

class ClientWeighingReportQueryDto extends createZodDto(
  clientWeighingReportQuerySchema,
) {}

@Roles(['client'])
@Controller('client-portal/organizations/:organizationId/reports')
export class ClientPortalReportsController {
  constructor(private readonly service: ClientPortalReportsService) {}

  @Get('weighings')
  weighings(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Query() query: ClientWeighingReportQueryDto,
  ) {
    return this.service.weighings(session.user.id, organizationId, query);
  }
}
