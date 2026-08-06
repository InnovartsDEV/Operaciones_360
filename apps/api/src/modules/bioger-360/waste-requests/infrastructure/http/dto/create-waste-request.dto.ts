import { createZodDto } from 'nestjs-zod';
import {
  createWasteRequestDraftSchema,
  createWasteRequestSchema,
  updateWasteRequestStatusSchema,
  wasteRequestPrecheckSchema,
} from '@repo/shared';

export class CreateWasteRequestDto extends createZodDto(
  createWasteRequestSchema,
) {}

export class WasteRequestPrecheckDto extends createZodDto(
  wasteRequestPrecheckSchema,
) {}

export class CreateWasteRequestDraftDto extends createZodDto(
  createWasteRequestDraftSchema,
) {}

export class UpdateWasteRequestStatusDto extends createZodDto(
  updateWasteRequestStatusSchema,
) {}
