import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
import { DeliveryProposalsService } from '../../application/delivery-proposals.service';
import {
  ApproveDeliveryProposalDto,
  ListDeliveryProposalsQueryDto,
  RejectDeliveryProposalDto,
} from './dto/delivery-proposal.dto';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';

@RequireActiveOrg()
@RequiresModule('RECEIVING', 'WASTE')
@Controller('delivery-proposals')
export class DeliveryProposalsController {
  constructor(private readonly service: DeliveryProposalsService) {}

  @MemberHasPermission({ permissions: { deliveryProposal: ['read'] } })
  @Get()
  list(
    @Session() session: UserSession,
    @Query() query: ListDeliveryProposalsQueryDto,
  ) {
    return this.service.list(session.session.activeOrganizationId!, query);
  }

  @MemberHasPermission({ permissions: { deliveryProposal: ['read'] } })
  @Get('pending-count')
  pendingCount(@Session() session: UserSession) {
    return this.service.pendingCount(session.session.activeOrganizationId!);
  }

  @MemberHasPermission({ permissions: { deliveryProposal: ['read'] } })
  @Get(':id')
  detail(
    @Session() session: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.detail(session.session.activeOrganizationId!, id);
  }

  @Audited('DeliveryProposal')
  @MemberHasPermission({ permissions: { deliveryProposal: ['approve'] } })
  @Post(':id/approve')
  approve(
    @Session() session: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveDeliveryProposalDto,
  ) {
    return this.service.approve(
      session.session.activeOrganizationId!,
      id,
      dto,
      session.user.id,
    );
  }

  @Audited('DeliveryProposal')
  @MemberHasPermission({ permissions: { deliveryProposal: ['approve'] } })
  @Post(':id/reject')
  reject(
    @Session() session: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectDeliveryProposalDto,
  ) {
    return this.service.reject(
      session.session.activeOrganizationId!,
      id,
      dto.reason,
      session.user.id,
    );
  }
}
