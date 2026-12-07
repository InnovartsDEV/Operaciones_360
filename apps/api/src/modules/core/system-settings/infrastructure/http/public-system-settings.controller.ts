import { Controller, Get } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';
import type { AuthBranding } from '@repo/shared';
import { SystemSettingsService } from '../../application/system-settings.service';

@AllowAnonymous()
@Controller('public/system-settings')
export class PublicSystemSettingsController {
  constructor(private readonly systemSettingsService: SystemSettingsService) {}

  @Get()
  async branding(): Promise<AuthBranding> {
    const settings = await this.systemSettingsService.get();
    return {
      authGradientFrom: settings.authGradientFrom.trim(),
      authGradientTo: settings.authGradientTo.trim(),
      particleColor: settings.particleColor.trim(),
      passwordMinLength: settings.passwordMinLength,
    };
  }
}
