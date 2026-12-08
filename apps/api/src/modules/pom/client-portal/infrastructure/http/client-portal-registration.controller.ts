import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { ClientPortalRegistrationService } from '../../application/client-portal-registration.service';
import { ClientPortalRegisterDto } from './dto/client-portal-register.dto';
import { CrossOrganization } from '../../../../../common/organization-scope/cross-organization.decorator';

@AllowAnonymous()
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 5, ttl: 60000 } })
@CrossOrganization()
@Controller(['customer-portal/register', 'client-portal/register'])
export class ClientPortalRegistrationController {
  constructor(private readonly service: ClientPortalRegistrationService) {}

  @Post()
  register(@Body() dto: ClientPortalRegisterDto) {
    return this.service.register(dto);
  }

  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get(':slug')
  findOrganization(@Param('slug') slug: string) {
    return this.service.findRegistrationOrganization(slug);
  }

  @Post(':slug')
  registerInOrganization(
    @Param('slug') slug: string,
    @Body() dto: ClientPortalRegisterDto,
  ) {
    return this.service.register(dto, slug);
  }
}
