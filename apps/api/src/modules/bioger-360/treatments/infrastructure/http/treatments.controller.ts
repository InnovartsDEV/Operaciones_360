import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../audit/infrastructure/http/audited.decorator';
import { TreatmentsService } from '../../application/treatments.service';
import { AssignTreatmentWasteTypeDto } from './dto/assign-treatment-waste-type.dto';
import { CreateTreatmentDto } from './dto/create-treatment.dto';
import { SetTreatmentActiveDto } from './dto/set-treatment-active.dto';
import { UpdateTreatmentDto } from './dto/update-treatment.dto';

@RequireActiveOrg()
@Controller('treatments')
export class TreatmentsController {
  constructor(private readonly treatmentsService: TreatmentsService) {}

  @MemberHasPermission({ permissions: { treatment: ['read'] } })
  @Get()
  findAll(
    @Session() session: UserSession,
    @Query('search') search?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.treatmentsService.findAll(
      session.session.activeOrganizationId!,
      includeInactive === 'true',
      search,
    );
  }

  @Audited('Treatment')
  @MemberHasPermission({ permissions: { treatment: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateTreatmentDto) {
    return this.treatmentsService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Treatment')
  @MemberHasPermission({ permissions: { treatment: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateTreatmentDto,
  ) {
    return this.treatmentsService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Treatment')
  @MemberHasPermission({ permissions: { treatment: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetTreatmentActiveDto,
  ) {
    return this.treatmentsService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
  }

  @Audited('Treatment')
  @MemberHasPermission({ permissions: { treatment: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.treatmentsService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('TreatmentWasteType')
  @MemberHasPermission({ permissions: { treatment: ['assignWasteType'] } })
  @Post(':id/waste-types')
  assignWasteType(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: AssignTreatmentWasteTypeDto,
  ) {
    return this.treatmentsService.assignWasteType(
      id,
      session.session.activeOrganizationId!,
      dto.wasteTypeId,
    );
  }

  @Audited('TreatmentWasteType')
  @MemberHasPermission({ permissions: { treatment: ['assignWasteType'] } })
  @Delete(':id/waste-types/:wasteTypeId')
  unassignWasteType(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('wasteTypeId') wasteTypeId: string,
  ) {
    return this.treatmentsService.unassignWasteType(
      id,
      session.session.activeOrganizationId!,
      wasteTypeId,
    );
  }
}
