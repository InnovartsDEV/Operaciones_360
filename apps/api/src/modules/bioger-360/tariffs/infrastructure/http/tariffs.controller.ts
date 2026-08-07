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
import { Audited } from '../../../../audit/infrastructure/http/audited.decorator';
import { TariffsService } from '../../application/tariffs.service';
import { CreateTariffDto } from './dto/create-tariff.dto';
import { UpdateTariffDto } from './dto/update-tariff.dto';
import { SetTariffStatusDto } from './dto/set-tariff-status.dto';

@RequireActiveOrg()
@Controller('tariffs')
export class TariffsController {
  constructor(private readonly tariffsService: TariffsService) {}

  @Audited('Tariff')
  @MemberHasPermission({ permissions: { tariff: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateTariffDto) {
    return this.tariffsService.create(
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
  ) {
    return this.tariffsService.findAll(
      session.session.activeOrganizationId!,
      search,
      limit ? Number(limit) : undefined,
      offset ? Number(offset) : undefined,
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.tariffsService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Tariff')
  @MemberHasPermission({ permissions: { tariff: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateTariffDto,
  ) {
    return this.tariffsService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Tariff')
  @MemberHasPermission({ permissions: { tariff: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.tariffsService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Tariff')
  @MemberHasPermission({ permissions: { tariff: ['toggleActive'] } })
  @Patch(':id/status')
  setStatus(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetTariffStatusDto,
  ) {
    return this.tariffsService.setStatus(
      id,
      session.session.activeOrganizationId!,
      dto.status,
    );
  }
}
