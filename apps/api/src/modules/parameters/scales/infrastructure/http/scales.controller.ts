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
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { ScalesService } from '../../application/scales.service';
import { CreateScaleDto } from './dto/create-scale.dto';
import { UpdateScaleDto } from './dto/update-scale.dto';
import { SetScaleActiveDto } from './dto/set-scale-active.dto';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';

@RequireActiveOrg()
@RequiresModule('WEIGHING')
@Controller('scales')
export class ScalesController {
  constructor(private readonly scalesService: ScalesService) {}

  @Audited('Scale')
  @MemberHasPermission({ permissions: { scale: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateScaleDto) {
    return this.scalesService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.scalesService.findAll(session.session.activeOrganizationId!);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.scalesService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Scale')
  @MemberHasPermission({ permissions: { scale: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateScaleDto,
  ) {
    return this.scalesService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Scale')
  @MemberHasPermission({ permissions: { scale: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.scalesService.remove(id, session.session.activeOrganizationId!);
  }

  @Audited('Scale')
  @MemberHasPermission({ permissions: { scale: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetScaleActiveDto,
  ) {
    return this.scalesService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
  }
}
