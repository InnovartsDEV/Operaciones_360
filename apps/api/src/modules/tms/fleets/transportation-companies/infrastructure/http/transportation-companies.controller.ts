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
import { TransportationCompaniesService } from '../../application/transportation-companies.service';
import { CreateTransportationCompanyDto } from './dto/create-transportation-company.dto';
import { UpdateTransportationCompanyDto } from './dto/update-transportation-company.dto';
import { SetTransportationCompanyActiveDto } from './dto/set-transportation-company-active.dto';

@RequireActiveOrg()
@Controller(['carriers', 'transportation-companies'])
export class TransportationCompaniesController {
  constructor(
    private readonly companiesService: TransportationCompaniesService,
  ) {}

  @Audited('TransportationCompany')
  @MemberHasPermission({ permissions: { transportationCompany: ['create'] } })
  @Post()
  create(
    @Session() session: UserSession,
    @Body() dto: CreateTransportationCompanyDto,
  ) {
    return this.companiesService.create(
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Get()
  findAll(@Session() session: UserSession) {
    return this.companiesService.findAll(session.session.activeOrganizationId!);
  }

  @Get(':id')
  findOne(@Session() session: UserSession, @Param('id') id: string) {
    return this.companiesService.findOne(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('TransportationCompany')
  @MemberHasPermission({ permissions: { transportationCompany: ['update'] } })
  @Patch(':id')
  update(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: UpdateTransportationCompanyDto,
  ) {
    return this.companiesService.update(
      id,
      session.session.activeOrganizationId!,
      dto,
    );
  }

  @Audited('TransportationCompany')
  @MemberHasPermission({ permissions: { transportationCompany: ['delete'] } })
  @Delete(':id')
  remove(@Session() session: UserSession, @Param('id') id: string) {
    return this.companiesService.remove(
      id,
      session.session.activeOrganizationId!,
    );
  }

  @Audited('TransportationCompany')
  @MemberHasPermission({
    permissions: { transportationCompany: ['toggleActive'] },
  })
  @Patch(':id/active')
  setActive(
    @Session() session: UserSession,
    @Param('id') id: string,
    @Body() dto: SetTransportationCompanyActiveDto,
  ) {
    return this.companiesService.setActive(
      id,
      session.session.activeOrganizationId!,
      dto.isActive,
    );
  }
}
