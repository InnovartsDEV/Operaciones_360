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
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { ParametersService } from '../../application/parameters.service';
import { CreateParameterDto } from './dto/create-parameter.dto';
import { UpdateParameterDto } from './dto/update-parameter.dto';
import { SetParameterActiveDto } from './dto/set-parameter-active.dto';

@RequireActiveOrg()
@Controller('parameters')
export class ParametersController {
  constructor(private readonly parametersService: ParametersService) {}

  @Audited('Parameter')
  @MemberHasPermission({ permissions: { parameter: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateParameterDto) {
    return this.parametersService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(
    @Session() session: UserSession,
    @Query('parameterTypeId') parameterTypeId?: string,
  ) {
    return this.parametersService.findAll(
      session.session.activeOrganizationId!,
      parameterTypeId,
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.parametersService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('Parameter')
  @MemberHasPermission({ permissions: { parameter: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateParameterDto,
  ) {
    return this.parametersService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Parameter')
  @MemberHasPermission({ permissions: { parameter: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.parametersService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  // Separate from `update` above so a role can toggle active/inactive
  // without being able to edit any other field — see the `toggleActive`
  // recipe in packages/shared/src/access-control.ts.
  @Audited('Parameter')
  @MemberHasPermission({ permissions: { parameter: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetParameterActiveDto,
  ) {
    return this.parametersService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
  }
}
