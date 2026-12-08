import { Controller, Get, Param } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { SiesaClientsSyncService } from '../../application/siesa-clients-sync.service';
import { SiesaAccountStatementService } from '../../application/siesa-account-statement.service';

@RequireActiveOrg()
@Controller(['integrations/siesa', 'siesa'])
export class SiesaController {
  constructor(
    private readonly siesaClientsSyncService: SiesaClientsSyncService,
    private readonly siesaAccountStatementService: SiesaAccountStatementService,
  ) {}

  @Audited('SiesaSync')
  @MemberHasPermission({ permissions: { siesa: ['sync'] } })
  @Get('clients/sync')
  pullClients(@Session() session: UserSession) {
    return this.siesaClientsSyncService.pullClients(
      session.session.activeOrganizationId!,
    );
  }

  @MemberHasPermission({ permissions: { siesa: ['read'] } })
  @Get('clients/:clientId/account-statement')
  accountStatement(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
  ) {
    return this.siesaAccountStatementService.forClient(
      session.session.activeOrganizationId!,
      clientId,
    );
  }
  @Get('clients/:clientId/cartera-status')
  carteraStatus(
    @Session() session: UserSession,
    @Param('clientId') clientId: string,
  ) {
    return this.siesaAccountStatementService.carteraStatusForClient(
      session.session.activeOrganizationId!,
      clientId,
    );
  }
}
