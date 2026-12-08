import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  MemberHasPermission,
  RequireActiveOrg,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Audited } from '../../../../core/audit/infrastructure/http/audited.decorator';
import { WasteRequestNotificationsService } from '../../application/waste-request-notifications.service';
import { UpdateWasteRequestNotificationSettingsDto } from './dto/waste-request-notification-settings.dto';
import { RequiresModule } from '../../../../../common/decorators/requires-module.decorator';

@RequireActiveOrg()
@RequiresModule('ORDERS')
@Controller([
  'orders/notification-settings',
  'waste-requests/notification-settings',
])
export class WasteRequestNotificationSettingsController {
  constructor(private readonly service: WasteRequestNotificationsService) {}

  @MemberHasPermission({
    permissions: { wasteRequest: ['manageNotificationSettings'] },
  })
  @Get()
  get(@Session() session: UserSession) {
    return this.service.getSettings(session.session.activeOrganizationId!);
  }

  @Audited('WasteRequestNotificationSettings')
  @MemberHasPermission({
    permissions: { wasteRequest: ['manageNotificationSettings'] },
  })
  @Patch()
  update(
    @Session() session: UserSession,
    @Body() dto: UpdateWasteRequestNotificationSettingsDto,
  ) {
    return this.service.updateSettings(
      session.session.activeOrganizationId!,
      dto,
    );
  }
}
