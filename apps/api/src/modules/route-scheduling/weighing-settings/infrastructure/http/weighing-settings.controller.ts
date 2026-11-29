import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { WeighingSettingsService } from '../../application/weighing-settings.service';
import { UpdateWeighingSettingsDto } from './dto/update-weighing-settings.dto';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';

@RequireActiveOrg()
@RequiresModule('WEIGHING')
@Controller('organization/weighing-settings')
export class WeighingSettingsController {
  constructor(private readonly weighingSettings: WeighingSettingsService) {}

  @Get()
  find(@Session() session: UserSession) {
    return this.weighingSettings.find(session.session.activeOrganizationId!);
  }

  @MemberHasPermission({ permissions: { organization: ['update'] } })
  @Patch()
  update(
    @Session() session: UserSession,
    @Body() dto: UpdateWeighingSettingsDto,
  ) {
    return this.weighingSettings.update(
      session.session.activeOrganizationId!,
      dto,
      session.user.id,
    );
  }
}
