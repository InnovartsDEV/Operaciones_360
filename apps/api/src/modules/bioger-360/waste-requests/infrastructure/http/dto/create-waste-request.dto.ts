import { createZodDto } from 'nestjs-zod';
import {
  carteraDecisionSchema,
  createWasteRequestDraftSchema,
  createWasteRequestSchema,
  generateQuoteSchema,
  scheduleWasteRequestSchema,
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

export class CarteraDecisionDto extends createZodDto(carteraDecisionSchema) {}

export class GenerateQuoteDto extends createZodDto(generateQuoteSchema) {}

export class ScheduleWasteRequestDto extends createZodDto(
  scheduleWasteRequestSchema,
) {}
