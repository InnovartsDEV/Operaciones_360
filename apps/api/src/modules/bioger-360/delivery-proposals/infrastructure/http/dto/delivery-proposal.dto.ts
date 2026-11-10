import { createZodDto } from 'nestjs-zod';
import {
  approveDeliveryProposalSchema,
  cancelDeliveryProposalSchema,
  createDeliveryReplacementSchema,
  listDeliveryProposalsQuerySchema,
  proposeRequestDeliveryWindowSchema,
  rejectDeliveryProposalSchema,
  requestDeliveryWindowChangeSchema,
} from '@repo/shared';

export class ApproveDeliveryProposalDto extends createZodDto(
  approveDeliveryProposalSchema,
) {}

export class RejectDeliveryProposalDto extends createZodDto(
  rejectDeliveryProposalSchema,
) {}

export class CancelDeliveryProposalDto extends createZodDto(
  cancelDeliveryProposalSchema,
) {}

export class CreateDeliveryReplacementDto extends createZodDto(
  createDeliveryReplacementSchema,
) {}

export class ProposeRequestDeliveryDto extends createZodDto(
  proposeRequestDeliveryWindowSchema,
) {}

export class RequestDeliveryWindowChangeDto extends createZodDto(
  requestDeliveryWindowChangeSchema,
) {}

export class ListDeliveryProposalsQueryDto extends createZodDto(
  listDeliveryProposalsQuerySchema,
) {}
