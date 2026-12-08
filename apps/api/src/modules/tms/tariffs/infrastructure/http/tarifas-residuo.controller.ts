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
import { TarifasResiduoService } from '../../application/tarifas-residuo.service';
import {
  CreateTarifaResiduoDto,
  SelectableTarifasResiduoQueryDto,
  SetTarifaStatusDto,
  UpdateTarifaResiduoDto,
} from './dto/tarifa.dto';

@RequireActiveOrg()
@Controller(['tariffs/items', 'tarifas-residuo'])
export class TarifasResiduoController {
  constructor(private readonly tarifasService: TarifasResiduoService) {}

  @Audited('TarifaResiduo')
  @MemberHasPermission({ permissions: { tariff: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateTarifaResiduoDto) {
    return this.tarifasService.create(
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
    return this.tarifasService.findAll(
      session.session.activeOrganizationId!,
      search,
      limit ? Number(limit) : undefined,
      offset ? Number(offset) : undefined,
    );
  }

  @Get('selectable')
  findSelectable(
    @Session() session: UserSession,
    @Query() query: SelectableTarifasResiduoQueryDto,
  ) {
    return this.tarifasService.findSelectable(
      session.session.activeOrganizationId!,
      query.clientId ?? null,
      {
        wasteTypeId: query.wasteTypeId,
        tratamientoId: query.tratamientoId,
      },
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.tarifasService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('TarifaResiduo')
  @MemberHasPermission({ permissions: { tariff: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateTarifaResiduoDto,
  ) {
    return this.tarifasService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('TarifaResiduo')
  @MemberHasPermission({ permissions: { tariff: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.tarifasService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('TarifaResiduo')
  @MemberHasPermission({ permissions: { tariff: ['toggleActive'] } })
  @Patch(':id/status')
  setStatus(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetTarifaStatusDto,
  ) {
    return this.tarifasService.setStatus(
      id,
      session.session.activeOrganizationId!,
      dto.status,
    );
  }
}
