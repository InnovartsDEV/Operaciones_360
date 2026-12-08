import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { TarifasResiduoService } from '../../application/tarifas-residuo.service';
import { AssignClienteTarifaResiduoDto } from './dto/tarifa.dto';

@RequireActiveOrg()
@Controller([
  'clients/:clientId/tariffs/items',
  'clients/:clientId/tarifas-residuo',
])
export class ClientTarifasResiduoController {
  constructor(private readonly tarifasService: TarifasResiduoService) {}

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

  @Audited('ClienteTarifaResiduo')
  @MemberHasPermission({ permissions: { tariff: ['assign'] } })
  @Post()
  assign(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
    @Body() dto: AssignClienteTarifaResiduoDto,
  ) {
    return this.tarifasService.assignToClient(
      clientId,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('ClienteTarifaResiduo')
  @MemberHasPermission({ permissions: { tariff: ['assign'] } })
  @Delete(':tarifaResiduoId')
  unassign(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
    @Param('tarifaResiduoId') tarifaResiduoId: string,
  ) {
    return this.tarifasService.unassignFromClient(
      clientId,
      tarifaResiduoId,
      session.session.activeOrganizationId!,
    );
  }
}
