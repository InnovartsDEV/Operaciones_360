import { createZodDto } from 'nestjs-zod';
import {
  addWasteRequestVehicleSchema,
  cancelDeliveryWindowSchema,
  updateDeliveryWindowSchema,
  cancelWasteRequestVehicleSchema,
  closeWasteRequestSchema,
  updateWasteRequestVehicleSchema,
  assignWasteRequestMemberSchema,
  carteraDecisionSchema,
  createInternalWasteRequestSchema,
  createWasteRequestDraftSchema,
  createWasteRequestSchema,
  generateQuoteSchema,
  rescheduleClientDeliverySchema,
  scheduleWasteRequestSchema,
  setWasteRequestAxleConfigurationSchema,
  setWasteRequestTripsSchema,
  updateWasteRequestSchema,
  updateWasteRequestStatusSchema,
  applyOrderTransitionSchema,
  markOrderRequirementSchema,
  wasteRequestPrecheckSchema,
} from '@repo/shared';

export class CreateWasteRequestDto extends createZodDto(
  createWasteRequestSchema,
) {}

export class CreateInternalWasteRequestDto extends createZodDto(
  createInternalWasteRequestSchema,
) {}

export class WasteRequestPrecheckDto extends createZodDto(
  wasteRequestPrecheckSchema,
) {}

export class CreateWasteRequestDraftDto extends createZodDto(
  createWasteRequestDraftSchema,
) {}

export class UpdateWasteRequestDto extends createZodDto(
  updateWasteRequestSchema,
) {}

export class UpdateWasteRequestStatusDto extends createZodDto(
  updateWasteRequestStatusSchema,
) {}

export class CarteraDecisionDto extends createZodDto(carteraDecisionSchema) {}

export class AssignWasteRequestMemberDto extends createZodDto(
  assignWasteRequestMemberSchema,
) {}

export class GenerateQuoteDto extends createZodDto(generateQuoteSchema) {}

export class SetWasteRequestTripsDto extends createZodDto(
  setWasteRequestTripsSchema,
) {}

export class SetWasteRequestAxleConfigurationDto extends createZodDto(
  setWasteRequestAxleConfigurationSchema,
) {}

export class RescheduleClientDeliveryDto extends createZodDto(
  rescheduleClientDeliverySchema,
) {}

export class UpdateDeliveryWindowDto extends createZodDto(
  updateDeliveryWindowSchema,
) {}

export class CancelDeliveryWindowDto extends createZodDto(
  cancelDeliveryWindowSchema,
) {}

export class ScheduleWasteRequestDto extends createZodDto(
  scheduleWasteRequestSchema,
) {}

export class AddWasteRequestVehicleDto extends createZodDto(
  addWasteRequestVehicleSchema,
) {}

export class UpdateWasteRequestVehicleDto extends createZodDto(
  updateWasteRequestVehicleSchema,
) {}

export class CloseWasteRequestDto extends createZodDto(
  closeWasteRequestSchema,
) {}

export class CancelWasteRequestVehicleDto extends createZodDto(
  cancelWasteRequestVehicleSchema,
) {}

export class ApplyOrderTransitionDto extends createZodDto(
  applyOrderTransitionSchema,
) {}

export class MarkOrderRequirementDto extends createZodDto(
  markOrderRequirementSchema,
) {}
