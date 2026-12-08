import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
} from '@nestjs/common';
import { Roles, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { CreateGeneratorDto } from '../../../../tms/clients/infrastructure/http/dto/generators.dto';
import { ClientPortalGeneratorsService } from '../../application/client-portal-generators.service';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';

@Roles(['client'])
@RequiresModule('CUSTOMER_PORTAL', 'WASTE')
@Controller([
  'customer-portal/organizations/:organizationId/generators',
  'client-portal/organizations/:organizationId/generators',
])
export class ClientPortalGeneratorsController {
  constructor(private readonly service: ClientPortalGeneratorsService) {}

  @Get()
  list(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.list(session.user.id, organizationId);
  }

  @Get('document-types')
  documentTypes(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
  ) {
    return this.service.documentTypes(session.user.id, organizationId);
  }

  @Audited('ClientGenerator')
  @Post()
  add(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateGeneratorDto,
  ) {
    return this.service.add(session.user.id, organizationId, dto);
  }

  @Audited('ClientGenerator')
  @Delete(':generatorId')
  @HttpCode(200)
  remove(
    @Session() session: UserSession,
    @Param('organizationId') organizationId: string,
    @Param('generatorId') generatorId: string,
  ) {
    return this.service.remove(session.user.id, organizationId, generatorId);
  }
}
