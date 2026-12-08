import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { ClientPortalDeliveriesService } from '../../application/client-portal-deliveries.service';
import {
  ClientRecurringDeliveryActionDto,
  CreateClientDeliveryDto,
  CreateClientRecurringDeliveryDto,
} from './dto/client-portal-deliveries.dto';
import {
  CancelDeliveryProposalDto,
  CreateDeliveryReplacementDto,
} from '../../../../yms/delivery-proposals/infrastructure/http/dto/delivery-proposal.dto';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';

@Roles(['client'])
@RequiresModule('CUSTOMER_PORTAL', 'RECEIVING', 'WASTE')
@Controller([
  'customer-portal/organizations/:organizationId/deliveries',
  'client-portal/organizations/:organizationId/deliveries',
])
export class ClientPortalDeliveriesController {
  constructor(private readonly service: ClientPortalDeliveriesService) {}

  @Get('references')
  listReferences(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.listReferences(session.user.id, organizationId);
  }

  @Get('cartera-status')
  getCarteraStatus(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.getCarteraStatus(session.user.id, organizationId);
  }

  @Get('proposals')
  listProposals(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.listProposals(session.user.id, organizationId);
  }

  @Audited('DeliveryProposal')
  @Post('proposals/replacements')
  createReplacement(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateDeliveryReplacementDto,
  ) {
    return this.service.createReplacement(session.user.id, organizationId, dto);
  }

  @Audited('DeliveryProposal')
  @Post('proposals/:id/cancel')
  cancelProposal(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelDeliveryProposalDto,
  ) {
    return this.service.cancelProposal(
      session.user.id,
      organizationId,
      id,
      dto.reason ?? null,
    );
  }

  @Audited('ClientDelivery')
  @Post()
  scheduleAdditional(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateClientDeliveryDto,
  ) {
    return this.service.scheduleAdditional(
      session.user.id,
      organizationId,
      dto,
    );
  }

  @Get('recurring')
  listRecurring(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.listRecurring(session.user.id, organizationId);
  }

  @Audited('ClientRecurringDelivery')
  @Post('recurring')
  createRecurring(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateClientRecurringDeliveryDto,
  ) {
    return this.service.createRecurring(session.user.id, organizationId, dto);
  }

  @Audited('ClientRecurringDelivery')
  @Patch('recurring/:id')
  applyRecurringAction(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ClientRecurringDeliveryActionDto,
  ) {
    return this.service.applyRecurringAction(
      session.user.id,
      organizationId,
      id,
      dto,
    );
  }
}
