import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import { ClientPortalRegistrationService } from '../../application/client-portal-registration.service';
import { ClientPortalRegisterDto } from './dto/client-portal-register.dto';

@AllowAnonymous()
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 5, ttl: 60000 } })
@Controller('client-portal/register')
export class ClientPortalRegistrationController {
  constructor(private readonly service: ClientPortalRegistrationService) {}

  @Post()
  register(@Body() dto: ClientPortalRegisterDto) {
    return this.service.register(dto);
  }
}
