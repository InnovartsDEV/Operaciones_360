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
import { AreasService } from '../../application/areas.service';
import { CreateAreaDto } from './dto/create-area.dto';
import { UpdateAreaDto } from './dto/update-area.dto';
import { SetAreaActiveDto } from './dto/set-area-active.dto';

@RequireActiveOrg()
@Controller('areas')
export class AreasController {
  constructor(private readonly areasService: AreasService) {}

  @Audited('Area')
  @MemberHasPermission({ permissions: { area: ['create'] } })
  @Post()
  create(@Session() session: UserSession, @Body() dto: CreateAreaDto) {
    return this.areasService.create(session.session.activeOrganizationId!, dto);
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.areasService.findAll(session.session.activeOrganizationId!);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.areasService.findOne(id, session.session.activeOrganizationId!);
  }

  @Audited('Area')
  @MemberHasPermission({ permissions: { area: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateAreaDto,
  ) {
    return this.areasService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('Area')
  @MemberHasPermission({ permissions: { area: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.areasService.remove(id, session.session.activeOrganizationId!);
  }

  // Separate from `update` above so a role can toggle active/inactive
  // without being able to edit any other field — see the `toggleActive`
  // recipe in packages/shared/src/access-control.ts.
  @Audited('Area')
  @MemberHasPermission({ permissions: { area: ['toggleActive'] } })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetAreaActiveDto,
  ) {
    return this.areasService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.active,
    );
  }
}
