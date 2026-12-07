import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { ClientsService } from '../../application/clients.service';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { SetClientActiveDto } from './dto/set-client-active.dto';
import { RecordCreditStudyDto } from './dto/record-credit-study.dto';
import { SetOverdueCarteraActionsDto } from './dto/set-overdue-cartera-actions.dto';
import {
  parseCarteraFilter,
  parseSiesaVerifiedFilter,
  parseStatusFilter,
} from './client-list-query';

@RequireActiveOrg()
@Controller('clients')
export class ClientsController {
  constructor(private readonly clientsService: ClientsService) {}

  @Audited('Client')
  @MemberHasPermission({ permissions: { client: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateClientDto) {
    return this.clientsService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(
    @Session() session: UserSession,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('cartera') cartera?: string,
    @Query('status') status?: string,
    @Query('siesaVerified') siesaVerified?: string,
  ) {
    return this.clientsService.findAll(
      session.session.activeOrganizationId!,
      search,
      limit ? Number(limit) : undefined,
      offset ? Number(offset) : undefined,
      {
        cartera: parseCarteraFilter(cartera),
        status: parseStatusFilter(status),
        siesaVerified: parseSiesaVerifiedFilter(siesaVerified),
      },
    );
  }

  @Get('filters')
  filters(@Session() session: UserSession) {
    return this.clientsService.getFilters(
      session.session.activeOrganizationId!,
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.clientsService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Client')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateClientDto,
  ) {
    return this.clientsService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Client')
  @MemberHasPermission({ permissions: { client: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.clientsService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Client')
  @MemberHasPermission({ permissions: { client: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetClientActiveDto,
  ) {
    return this.clientsService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.isActive,
    );
  }

  @Audited('Client')
  @MemberHasPermission({ permissions: { client: ['invitePortal'] } })
  @Post(':id/portal-access')
  invitePortalAccess(@Session() session: UserSession, @Param('id') id: string) {
    return this.clientsService.invitePortalAccess(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Client')
  @MemberHasPermission({ permissions: { client: ['creditStudy'] } })
  @Patch(':id/credit-study')
  recordCreditStudy(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: RecordCreditStudyDto,
  ) {
    return this.clientsService.recordCreditStudy(
      id,
      session.session.activeOrganizationId!,
      dto,
      session.user.id,
    );
  }

  @Audited('Client')
  @MemberHasPermission({ permissions: { client: ['allowOverdueCartera'] } })
  @Patch(':id/overdue-cartera-actions')
  setOverdueCarteraActions(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetOverdueCarteraActionsDto,
  ) {
    return this.clientsService.setOverdueCarteraActions(
      id,
      session.session.activeOrganizationId!,
      dto,
      session.user.id,
    );
  }
}
