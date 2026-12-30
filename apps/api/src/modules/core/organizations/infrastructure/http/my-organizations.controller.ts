import { Controller, Get, Query } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { OrganizationsService } from '../../application/organizations.service';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';
import { OrganizationListQueryDto } from './dto/organization-list-query.dto';

@CrossOrganization()
@Controller('organizations')
export class MyOrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get()
  findMine(
    @Session() session: UserSession,
    @Query() query: OrganizationListQueryDto,
  ) {
    return this.organizationsService.findForUser(session.user.id, query);
  }
}
