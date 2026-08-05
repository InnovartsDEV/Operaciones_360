import { Controller, Get } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../audit/infrastructure/http/audited.decorator';
import { SiesaClientsSyncService } from '../../application/siesa-clients-sync.service';

@RequireActiveOrg()
@Controller('siesa')
export class SiesaController {
  constructor(
    private readonly siesaClientsSyncService: SiesaClientsSyncService,
  ) {}

  @Audited('SiesaSync')
  @MemberHasPermission({ permissions: { siesa: ['sync'] } })
  @Get('clients/sync')
  pullClients(@Session() session: UserSession) {
    return this.siesaClientsSyncService.pullClients(
      session.session.activeOrganizationId!,
    );
  }
}
