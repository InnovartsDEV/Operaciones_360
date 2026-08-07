import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../audit/infrastructure/http/audited.decorator';
import { TariffsService } from '../../application/tariffs.service';
import { AssignClientTariffDto } from './dto/assign-client-tariff.dto';

// Split from TariffsController so the pivot's assign/unassign don't leak
// into ClientsController either — same "one controller per boundary" logic
// as the rest of bioger-360.
@RequireActiveOrg()
@Controller('clients/:clientId/tariffs')
export class ClientTariffsController {
  constructor(private readonly tariffsService: TariffsService) {}

  @Get()
  listByClient(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
  ) {
    return this.tariffsService.listByClient(
      clientId,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('ClientTariff')
  @MemberHasPermission({ permissions: { tariff: ['assign'] } })
  @Post()
  assign(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
    @Body() dto: AssignClientTariffDto,
  ) {
    return this.tariffsService.assignToClient(
      clientId,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('ClientTariff')
  @MemberHasPermission({ permissions: { tariff: ['assign'] } })
  @Delete(':tariffId')
  unassign(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
    @Param('tariffId') tariffId: string,
  ) {
    return this.tariffsService.unassignFromClient(
      clientId,
      tariffId,
      session.session.activeOrganizationId!,
    );
  }
}
