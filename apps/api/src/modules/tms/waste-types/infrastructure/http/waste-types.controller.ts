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
import { WasteTypesService } from '../../application/waste-types.service';
import { CreateWasteTypeDto } from './dto/create-waste-type.dto';
import { UpdateWasteTypeDto } from './dto/update-waste-type.dto';
import { WasteTypeListQueryDto } from './dto/waste-type-list-query.dto';
import { SetWasteTypeActiveDto } from './dto/set-waste-type-active.dto';

@RequireActiveOrg()
@Controller(['items', 'waste-types'])
export class WasteTypesController {
  constructor(private readonly wasteTypesService: WasteTypesService) {}

  @Audited('WasteType')
  @MemberHasPermission({ permissions: { wasteType: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateWasteTypeDto) {
    return this.wasteTypesService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(
    @Session() session: UserSession,
    @Query() query: WasteTypeListQueryDto,
  ) {
    return this.wasteTypesService.findAll(
      session.session.activeOrganizationId!,
      query,
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.wasteTypesService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('WasteType')
  @MemberHasPermission({ permissions: { wasteType: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateWasteTypeDto,
  ) {
    return this.wasteTypesService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('WasteType')
  @MemberHasPermission({ permissions: { wasteType: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetWasteTypeActiveDto,
  ) {
    return this.wasteTypesService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
  }

  @Audited('WasteType')
  @MemberHasPermission({ permissions: { wasteType: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.wasteTypesService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }
}
