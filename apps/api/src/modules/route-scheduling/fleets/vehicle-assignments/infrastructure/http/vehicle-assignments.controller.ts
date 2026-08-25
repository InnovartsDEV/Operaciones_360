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
import { Audited } from '../../../../../audit/infrastructure/http/audited.decorator';
import { VehicleAssignmentsService } from '../../application/vehicle-assignments.service';
import { CreateVehicleAssignmentDto } from './dto/create-vehicle-assignment.dto';
import { UpdateVehicleAssignmentDto } from './dto/update-vehicle-assignment.dto';
import { SetVehicleAssignmentActiveDto } from './dto/set-vehicle-assignment-active.dto';

@RequireActiveOrg()
@Controller('vehicle-assignments')
export class VehicleAssignmentsController {
  constructor(
    private readonly assignmentsService: VehicleAssignmentsService,
  ) {}

  @Audited('VehicleAssignment')
  @MemberHasPermission({ permissions: { vehicleAssignment: ['create'] } })
  @Post()
  create(
    @Session() session: UserSession,
    @Body() dto: CreateVehicleAssignmentDto,
  ) {
    return this.assignmentsService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.assignmentsService.findAll(
      session.session.activeOrganizationId!,
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.assignmentsService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('VehicleAssignment')
  @MemberHasPermission({ permissions: { vehicleAssignment: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateVehicleAssignmentDto,
  ) {
    return this.assignmentsService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('VehicleAssignment')
  @MemberHasPermission({ permissions: { vehicleAssignment: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.assignmentsService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('VehicleAssignment')
  @MemberHasPermission({
    permissions: { vehicleAssignment: ['toggleActive'] },
  })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetVehicleAssignmentActiveDto,
  ) {
    return this.assignmentsService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.isActive,
    );
  }
}
