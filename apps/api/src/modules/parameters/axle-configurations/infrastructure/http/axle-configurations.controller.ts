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
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';
import { AxleConfigurationsService } from '../../application/axle-configurations.service';
import { CreateAxleConfigurationDto } from './dto/create-axle-configuration.dto';
import { UpdateAxleConfigurationDto } from './dto/update-axle-configuration.dto';
import { AxleConfigurationListQueryDto } from './dto/axle-configuration-list-query.dto';
import { SetAxleConfigurationActiveDto } from './dto/set-axle-configuration-active.dto';

@RequireActiveOrg()
@RequiresModule('WEIGHING')
@Controller('axle-configurations')
export class AxleConfigurationsController {
  constructor(private readonly service: AxleConfigurationsService) {}

  @Audited('AxleConfiguration')
  @MemberHasPermission({ permissions: { axleConfiguration: ['create'] } })
  @Post()
  create(
    @Session() session: UserSession,
    @Body() dto: CreateAxleConfigurationDto,
  ) {
    return this.service.create(session.session.activeOrganizationId!, dto);
  }

  @Get()
  findAll(
    @Session() session: UserSession,
    @Query() query: AxleConfigurationListQueryDto,
  ) {
    return this.service.findAll(session.session.activeOrganizationId!, query);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.findOne(id, session.session.activeOrganizationId!);
  }

  @Audited('AxleConfiguration')
  @MemberHasPermission({ permissions: { axleConfiguration: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateAxleConfigurationDto,
  ) {
    return this.service.update(id, session.session.activeOrganizationId!, dto);
  }

  @Audited('AxleConfiguration')
  @MemberHasPermission({
    permissions: { axleConfiguration: ['toggleActive'] },
  })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetAxleConfigurationActiveDto,
  ) {
    return this.service.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
  }

  @Audited('AxleConfiguration')
  @MemberHasPermission({ permissions: { axleConfiguration: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.service.remove(id, session.session.activeOrganizationId!);
  }
}
