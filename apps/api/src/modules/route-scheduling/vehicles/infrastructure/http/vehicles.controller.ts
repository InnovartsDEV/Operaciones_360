import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../audit/infrastructure/http/audited.decorator';
import { VehiclesService } from '../../application/vehicles.service';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { UpdateVehicleDto } from './dto/update-vehicle.dto';
import { SetVehicleActiveDto } from './dto/set-vehicle-active.dto';

@RequireActiveOrg()
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehiclesService: VehiclesService) {}

  @Audited('Vehicle')
  @MemberHasPermission({ permissions: { vehicle: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateVehicleDto) {
    return this.vehiclesService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.vehiclesService.findAll(session.session.activeOrganizationId!);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.vehiclesService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Vehicle')
  @MemberHasPermission({ permissions: { vehicle: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateVehicleDto,
  ) {
    return this.vehiclesService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Vehicle')
  @MemberHasPermission({ permissions: { vehicle: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.vehiclesService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Vehicle')
  @MemberHasPermission({ permissions: { vehicle: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetVehicleActiveDto,
  ) {
    return this.vehiclesService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.isActive,
    );
  }
}
