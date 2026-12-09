import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
import { Audited } from '../../core/audit/infrastructure/http/audited.decorator';
import { ClientGeneratorsService } from '../../tms/fleets/client-generators/application/client-generators.service';
import {
  CreateGeneratorDto,
  SetGeneratorActiveDto,
  UpdateGeneratorDto,
} from '../../tms/clients/infrastructure/http/dto/generators.dto';
import { RequiresModule } from '../../../common/decorators/requires-module.decorator';

@RequireActiveOrg()
@RequiresModule('WASTE')
@Controller('clients/:id/generators')
export class ClientGeneratorsController {
  constructor(private readonly generators: ClientGeneratorsService) {}

  @Get()
  list(@Session() session: UserSession, @Param('id') id: string) {
    return this.generators.list(session.session.activeOrganizationId!, id, {
      includeInactive: true,
    });
  }

  @Get('document-types')
  documentTypes(@Session() session: UserSession) {
    return this.generators.documentTypes(session.session.activeOrganizationId!);
  }

  @Audited('ClientGenerator')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Post()
  add(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: CreateGeneratorDto,
  ) {
    return this.generators.add(session.session.activeOrganizationId!, id, dto);
  }

  @Audited('ClientGenerator')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Patch(':generatorId')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('generatorId') generatorId: string,
    @Body() dto: UpdateGeneratorDto,
  ) {
    return this.generators.update(
      session.session.activeOrganizationId!,
      id,
      generatorId,
      dto,
    );
  }

  @Audited('ClientGenerator')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Patch(':generatorId/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('generatorId') generatorId: string,
    @Body() dto: SetGeneratorActiveDto,
  ) {
    return this.generators.setActive(
      session.session.activeOrganizationId!,
      id,
      generatorId,
      dto.active,
    );
  }

  @Audited('ClientGenerator')
  @MemberHasPermission({ permissions: { client: ['update'] } })
  @Delete(':generatorId')
  @HttpCode(200)
  async remove(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Param('generatorId') generatorId: string,
  ) {
    await this.generators.remove(
      session.session.activeOrganizationId!,
      id,
      generatorId,
    );
    return { removed: true };
  }
}
