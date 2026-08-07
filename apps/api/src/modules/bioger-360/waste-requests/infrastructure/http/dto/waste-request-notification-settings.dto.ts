import { createZodDto } from 'nestjs-zod';
import { updateWasteRequestNotificationSettingsSchema } from '@repo/shared';

export class UpdateWasteRequestNotificationSettingsDto extends createZodDto(
  updateWasteRequestNotificationSettingsSchema,
) {}
