import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { TarifasVehiculoService } from '../../application/tarifas-vehiculo.service';
import { AssignClienteTarifaVehiculoDto } from './dto/tarifa.dto';

@RequireActiveOrg()
@Controller([
  'clients/:clientId/tariffs/vehicles',
  'clients/:clientId/tarifas-vehiculo',
])
export class ClientTarifasVehiculoController {
  constructor(private readonly tarifasService: TarifasVehiculoService) {}

  @Get()
  listByClient(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
  ) {
    return this.tarifasService.listByClient(
      clientId,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('ClienteTarifaVehiculo')
  @MemberHasPermission({ permissions: { tariff: ['assign'] } })
  @Post()
  assign(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
    @Body() dto: AssignClienteTarifaVehiculoDto,
  ) {
    return this.tarifasService.assignToClient(
      clientId,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('ClienteTarifaVehiculo')
  @MemberHasPermission({ permissions: { tariff: ['assign'] } })
  @Delete(':tarifaVehiculoId')
  unassign(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
    @Param('tarifaVehiculoId') tarifaVehiculoId: string,
  ) {
    return this.tarifasService.unassignFromClient(
      clientId,
      tarifaVehiculoId,
      session.session.activeOrganizationId!,
    );
  }
}
