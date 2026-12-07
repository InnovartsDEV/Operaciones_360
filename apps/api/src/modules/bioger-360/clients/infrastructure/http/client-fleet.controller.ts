import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { ClientFleetService } from '../../../../route-scheduling/fleets/client-fleet/application/client-fleet.service';
import { ClientsService } from '../../application/clients.service';
import {
  CreateClientDriverDto,
  CreateStaffClientVehicleDto,
  SetClientFleetActiveDto,
  UpdateClientDriverDto,
  UpdateStaffClientVehicleDto,
} from './dto/client-fleet.dto';

@RequireActiveOrg()
@Controller('clients/:id/fleet')
export class ClientFleetController {
  constructor(
    private readonly clientsService: ClientsService,
    private readonly fleet: ClientFleetService,
  ) {}

  private async scope(session: UserSession, clientId: string) {
    const organizationId = session.session.activeOrganizationId!;
    await this.clientsService.findOne(clientId, organizationId);
    return organizationId;
  }

  @Get()
  async getFleet(@Session() session: UserSession, @Param('id') id: string) {
    return this.fleet.getFleet(await this.scope(session, id), id);
  }

  @Get('vehicles')
  async listVehicles(@Session() session: UserSession, @Param('id') id: string) {
    return this.fleet.listVehicles(await this.scope(session, id), id);
  }

  @Audited('ClientFleet')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Post('vehicles')
  async createVehicle(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: CreateStaffClientVehicleDto,
  ) {
    return this.fleet.createVehicle(await this.scope(session, id), id, dto);
  }

  @Audited('ClientFleet')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Patch('vehicles/:vehicleId')
  async updateVehicle(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('vehicleId') vehicleId: string,
    @Body() dto: UpdateStaffClientVehicleDto,
  ) {
    return this.fleet.updateVehicle(
      await this.scope(session, id),
      id,
      vehicleId,
      dto,
    );
  }

  @Audited('ClientFleet')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Patch('vehicles/:vehicleId/active')
  async setVehicleActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('vehicleId') vehicleId: string,
    @Body() dto: SetClientFleetActiveDto,
  ) {
    return this.fleet.setVehicleActive(
      await this.scope(session, id),
      id,
      vehicleId,
      dto.isActive,
    );
  }

  @Get('drivers')
  async listDrivers(@Session() session: UserSession, @Param('id') id: string) {
    return this.fleet.listDrivers(await this.scope(session, id), id);
  }

  @Audited('ClientFleet')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Post('drivers')
  async createDriver(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: CreateClientDriverDto,
  ) {
    return this.fleet.createDriver(await this.scope(session, id), id, dto);
  }

  @Audited('ClientFleet')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Patch('drivers/:driverId')
  async updateDriver(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('driverId') driverId: string,
    @Body() dto: UpdateClientDriverDto,
  ) {
    return this.fleet.updateDriver(
      await this.scope(session, id),
      id,
      driverId,
      dto,
    );
  }

  @Audited('ClientFleet')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Patch('drivers/:driverId/active')
  async setDriverActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('driverId') driverId: string,
    @Body() dto: SetClientFleetActiveDto,
  ) {
    return this.fleet.setDriverActive(
      await this.scope(session, id),
      id,
      driverId,
      dto.isActive,
    );
  }
}
