import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { WasteRequestStatus } from '@prisma/client';
import { Audited } from '../../../../audit/infrastructure/http/audited.decorator';
import { WasteRequestsService } from '../../application/waste-requests.service';
import { CreateWasteRequestDto } from './dto/create-waste-request.dto';

@RequireActiveOrg()
@Controller('waste-requests')
export class WasteRequestsController {
  constructor(private readonly wasteRequestsService: WasteRequestsService) {}

  @Audited('WasteRequest')
  @MemberHasPermission({ permissions: { wasteRequest: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateWasteRequestDto) {
    return this.wasteRequestsService.create(
      session.session.activeOrganizationId!,
      'INTERNAL',
      dto,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['read'] } })
  @Get()
  findAll(
    @Session() session: UserSession,
    @Query('status') status?: WasteRequestStatus,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.wasteRequestsService.findAll(
      session.session.activeOrganizationId!,
      status,
      search,
      limit ? Number(limit) : undefined,
      offset ? Number(offset) : undefined,
    );
  }

  @MemberHasPermission({ permissions: { wasteRequest: ['read'] } })
  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.wasteRequestsService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }
}
