import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import {
  CreateClientDriverDto,
  CreateClientVehicleDto,
  SetClientFleetActiveDto,
  UpdateClientDriverDto,
  UpdateClientVehicleDto,
} from '../../../../tms/clients/infrastructure/http/dto/client-fleet.dto';
import { ClientPortalFleetService } from '../../application/client-portal-fleet.service';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';

@Roles(['client'])
@RequiresModule('CUSTOMER_PORTAL')
@Controller([
  'customer-portal/organizations/:organizationId/fleet',
  'client-portal/organizations/:organizationId/fleet',
])
export class ClientPortalFleetController {
  constructor(private readonly service: ClientPortalFleetService) {}

  @Get('vehicles')
  listVehicles(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.listVehicles(session.user.id, organizationId);
  }

  @Audited('ClientFleet')
  @Post('vehicles')
  createVehicle(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateClientVehicleDto,
  ) {
    return this.service.createVehicle(session.user.id, organizationId, dto);
  }

  @Audited('ClientFleet')
  @Patch('vehicles/:vehicleId')
  updateVehicle(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('vehicleId') vehicleId: string,
    @Body() dto: UpdateClientVehicleDto,
  ) {
    return this.service.updateVehicle(
      session.user.id,
      organizationId,
      vehicleId,
      dto,
    );
  }

  @Audited('ClientFleet')
  @Patch('vehicles/:vehicleId/active')
  setVehicleActive(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('vehicleId') vehicleId: string,
    @Body() dto: SetClientFleetActiveDto,
  ) {
    return this.service.setVehicleActive(
      session.user.id,
      organizationId,
      vehicleId,
      dto.isActive,
    );
  }

  @Get('drivers')
  listDrivers(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.listDrivers(session.user.id, organizationId);
  }

  @Audited('ClientFleet')
  @Post('drivers')
  createDriver(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateClientDriverDto,
  ) {
    return this.service.createDriver(session.user.id, organizationId, dto);
  }

  @Audited('ClientFleet')
  @Patch('drivers/:driverId')
  updateDriver(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('driverId') driverId: string,
    @Body() dto: UpdateClientDriverDto,
  ) {
    return this.service.updateDriver(
      session.user.id,
      organizationId,
      driverId,
      dto,
    );
  }

  @Audited('ClientFleet')
  @Patch('drivers/:driverId/active')
  setDriverActive(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('driverId') driverId: string,
    @Body() dto: SetClientFleetActiveDto,
  ) {
    return this.service.setDriverActive(
      session.user.id,
      organizationId,
      driverId,
      dto.isActive,
    );
  }
}
