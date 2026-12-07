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
import { Audited } from '../../../../../core/audit/infrastructure/http/audited.decorator';
import { ApiResponseDto } from '../../../../../../common/res/response';
import { VehicleAssignmentsService } from '../../application/vehicle-assignments.service';
import { CreateVehicleAssignmentDto } from './dto/create-vehicle-assignment.dto';
import { UpdateVehicleAssignmentDto } from './dto/update-vehicle-assignment.dto';
import { SetVehicleAssignmentActiveDto } from './dto/set-vehicle-assignment-active.dto';

@RequireActiveOrg()
@Controller('vehicle-assignments')
export class VehicleAssignmentsController {
  constructor(private readonly assignmentsService: VehicleAssignmentsService) {}

  @Audited('VehicleAssignment')
  @MemberHasPermission({ permissions: { vehicleAssignment: ['create'] } })
  @Post()
  async create(
    @Session() session: UserSession,
    @Body() dto: CreateVehicleAssignmentDto,
  ) {
    const { assignment, notification } = await this.assignmentsService.create(
      session.session.activeOrganizationId!,
      dto,
    );
    return ApiResponseDto.ok(assignment, 'OK', { notification });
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
  async remove(@Session() session: UserSession, @Param('id') id: string) {
    const { assignment, notification } = await this.assignmentsService.remove(
      id,
      session.session.activeOrganizationId!,
    );
    return ApiResponseDto.ok(assignment, 'OK', { notification });
  }

  @Audited('VehicleAssignment')
  @MemberHasPermission({
    permissions: { vehicleAssignment: ['toggleActive'] },
  })
  @Patch(':id/active')
  async setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetVehicleAssignmentActiveDto,
  ) {
    const { assignment, notification } =
      await this.assignmentsService.setActive(
        id,
        session.session.activeOrganizationId!,
        dto.isActive,
      );
    return ApiResponseDto.ok(assignment, 'OK', { notification });
  }
}
