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
import { TarifasVehiculoService } from '../../application/tarifas-vehiculo.service';
import {
  CreateTarifaVehiculoDto,
  SelectableTarifasVehiculoQueryDto,
  SetTarifaStatusDto,
  UpdateTarifaVehiculoDto,
} from './dto/tarifa.dto';

@RequireActiveOrg()
@Controller(['tariffs/vehicles', 'tarifas-vehiculo'])
export class TarifasVehiculoController {
  constructor(private readonly tarifasService: TarifasVehiculoService) {}

  @Audited('TarifaVehiculo')
  @MemberHasPermission({ permissions: { tariff: ['create'] } })
  @Post()
  create(
    @Session() session: UserSession,
    @Body() dto: CreateTarifaVehiculoDto,
  ) {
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
    @Query() query: SelectableTarifasVehiculoQueryDto,
  ) {
    return this.tarifasService.findSelectable(
      session.session.activeOrganizationId!,
      query.clientId ?? null,
      { vehicleTypeId: query.vehicleTypeId },
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.tarifasService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('TarifaVehiculo')
  @MemberHasPermission({ permissions: { tariff: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateTarifaVehiculoDto,
  ) {
    return this.tarifasService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('TarifaVehiculo')
  @MemberHasPermission({ permissions: { tariff: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.tarifasService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('TarifaVehiculo')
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
