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
import { Audited } from '../../../audit/infrastructure/http/audited.decorator';
import { ParameterTypesService } from '../../application/parameter-types.service';
import { CreateParameterTypeDto } from './dto/create-parameter-type.dto';
import { UpdateParameterTypeDto } from './dto/update-parameter-type.dto';

@RequireActiveOrg()
@Controller('parameter-types')
export class ParameterTypesController {
  constructor(private readonly parameterTypesService: ParameterTypesService) {}

  @Audited('ParameterType')
  @MemberHasPermission({ permissions: { parameterType: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateParameterTypeDto) {
    return this.parameterTypesService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.parameterTypesService.findAll(
      session.session.activeOrganizationId!,
    );
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.parameterTypesService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('ParameterType')
  @MemberHasPermission({ permissions: { parameterType: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateParameterTypeDto,
  ) {
    return this.parameterTypesService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('ParameterType')
  @MemberHasPermission({ permissions: { parameterType: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.parameterTypesService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }
}
