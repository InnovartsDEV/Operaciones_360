import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { TreatmentsService } from '../../application/treatments.service';
import { CreateTreatmentDto } from './dto/create-treatment.dto';
import { SetTreatmentActiveDto } from './dto/set-treatment-active.dto';
import { SetTreatmentWasteTypesDto } from './dto/set-treatment-waste-types.dto';
import { UpdateTreatmentDto } from './dto/update-treatment.dto';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';

@RequireActiveOrg()
@RequiresModule('WASTE')
@Controller('treatments')
export class TreatmentsController {
  constructor(private readonly treatmentsService: TreatmentsService) {}

  @MemberHasPermission({ permissions: { treatment: ['read'] } })
  @Get()
  findAll(
    @Session() session: UserSession,
    @Query('search') search?: string,
    @Query('includeInactive') includeInactive?: string,
    @Query('wasteTypeId') wasteTypeId?: string,
  ) {
    return this.treatmentsService.findAll(
      session.session.activeOrganizationId!,
      includeInactive === 'true',
      search,
      wasteTypeId,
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

  @Audited('Treatment')
  @MemberHasPermission({ permissions: { treatment: ['assignWasteType'] } })
  @Put(':id/waste-types')
  setWasteTypes(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetTreatmentWasteTypesDto,
  ) {
    return this.treatmentsService.setWasteTypes(
      id,
      session.session.activeOrganizationId!,
      dto.items,
    );
  }
}
